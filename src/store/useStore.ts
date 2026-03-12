import { create } from 'zustand';
import { AppState, TankerSize, InvoiceSettings, SyncOperation } from '../types';
import { supabase } from '../lib/supabase';
import { generateId } from '../lib/utils';

const initialTankerSizes: TankerSize[] = [
  { id: 't1', name: '5000L', price: 150 },
  { id: 't2', name: '30000L', price: 750 },
];

const initialInvoiceSettings: InvoiceSettings = {
  companyName: 'KeiYaShiv Water Supply',
  companyAddress: '123, Water Works Road, City - 380001',
  footerNote: 'Thank you for your business!',
  terms: 'Payment due within 7 days of invoice date.',
  invoiceDay: 1,
  autoEmail: true,
  ccEmails: '',
};

const toSnakeCase = (obj: any) => {
  if (!obj || typeof obj !== 'object') return obj;
  const newObj: any = {};
  for (const key in obj) {
    const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
    newObj[snakeKey] = obj[key];
  }
  return newObj;
};

const toCamelCase = (obj: any) => {
  if (!obj || typeof obj !== 'object') return obj;
  const newObj: any = {};
  for (const key in obj) {
    const camelKey = key.replace(/_([a-z])/g, (g) => g[1].toUpperCase());
    newObj[camelKey] = obj[key];
  }
  return newObj;
};

const getLocalData = () => {
  try {
    const data = localStorage.getItem('keiyashiv_local_db');
    return data ? JSON.parse(data) : null;
  } catch { return null; }
};

const setLocalData = (state: any) => {
  try {
    const dataToSave = {
      clients: state.clients,
      drivers: state.drivers,
      entries: state.entries,
      payments: state.payments,
      tankerSizes: state.tankerSizes,
      invoiceSettings: state.invoiceSettings,
      lastAutoInvoiceDate: state.lastAutoInvoiceDate,
      syncQueue: state.syncQueue // Save queue for offline persistence
    };
    localStorage.setItem('keiyashiv_local_db', JSON.stringify(dataToSave));
  } catch (e) { console.error("Local storage error", e); }
};

export const useStore = create<AppState>()((set, get) => ({
  clients: [],
  drivers: [],
  entries: [],
  payments: [],
  tankerSizes: initialTankerSizes,
  invoiceSettings: initialInvoiceSettings,
  lastAutoInvoiceDate: null,
  
  isOnline: navigator.onLine,
  isSyncing: false,
  syncQueue: [],
  isLoading: true,
  error: null,

  clearError: () => set({ error: null }),

  processSyncQueue: async () => {
    const { syncQueue, isSyncing, isOnline } = get();
    if (syncQueue.length === 0 || isSyncing || !isOnline) return;

    set({ isSyncing: true });
    let successCount = 0;
    const currentQueue = [...syncQueue];

    for (const op of currentQueue) {
      try {
        let error = null;
        if (op.action === 'INSERT') {
          const { error: err } = await supabase.from(op.table).insert([toSnakeCase(op.data)]);
          error = err;
        } else if (op.action === 'UPDATE') {
          const { error: err } = await supabase.from(op.table).update(toSnakeCase(op.data)).eq('id', op.recordId);
          error = err;
        } else if (op.action === 'DELETE') {
          const { error: err } = await supabase.from(op.table).delete().eq('id', op.recordId);
          error = err;
        }

        if (error) {
          // If it's a duplicate key or similar non-network error, we log and skip to avoid blocking the queue forever
          if (error.code === '23505') {
             console.warn(`Record already exists (${op.table}), skipping insert.`);
          } else if (error.message.includes('Failed to fetch')) {
             throw new Error('Network error during sync'); // Break loop, try later
          } else {
             console.error(`DB Sync Error on ${op.table} ${op.action}:`, error);
          }
        }
        successCount++;
      } catch (e) {
        console.warn("Sync interrupted by network failure. Will retry later.");
        break; // Stop processing to maintain order
      }
    }

    // Remove successful operations
    if (successCount > 0) {
      set(state => {
        const remainingQueue = state.syncQueue.slice(successCount);
        const newState = { ...state, syncQueue: remainingQueue, isSyncing: false };
        setLocalData(newState);
        return newState;
      });
      
      // If fully synced, refresh data silently to ensure consistency
      if (get().syncQueue.length === 0) {
        get().loadData(true);
      }
    } else {
      set({ isSyncing: false });
    }
  },

  loadData: async (silent = false) => {
    if (!silent) set({ isLoading: true, error: null });
    
    // 1. Load local data immediately for instant UI
    const localData = getLocalData();
    if (localData) {
      set({ ...localData, isLoading: false });
    }

    // 2. If offline, stop here
    if (!navigator.onLine) {
      set({ isOnline: false, isLoading: false });
      return;
    }

    set({ isOnline: true });

    // 3. Process any pending syncs BEFORE fetching fresh data
    if (get().syncQueue.length > 0) {
      await get().processSyncQueue();
    }

    // 4. Fetch fresh truth from Supabase
    try {
      const [
        { data: clients, error: errClients },
        { data: drivers, error: errDrivers },
        { data: entries, error: errEntries },
        { data: payments, error: errPayments },
        { data: sizes, error: errSizes },
        { data: settings, error: errSettings }
      ] = await Promise.all([
        supabase.from('clients').select('*').order('name'),
        supabase.from('drivers').select('*').order('name'),
        supabase.from('entries').select('*').order('date', { ascending: false }),
        supabase.from('payments').select('*').order('date', { ascending: false }),
        supabase.from('tanker_sizes').select('*').order('name'),
        supabase.from('invoice_settings').select('*').eq('id', 1).single(),
      ]);

      const fetchError = [errClients, errDrivers, errEntries, errPayments, errSizes, errSettings]
        .find(e => e?.message?.includes('Failed to fetch'));
        
      if (fetchError) throw new Error('Database connection failed');

      let finalSizes = sizes;
      if (!errSizes && (!sizes || sizes.length === 0)) {
        await supabase.from('tanker_sizes').insert(initialTankerSizes.map(toSnakeCase));
        const { data: newSizes } = await supabase.from('tanker_sizes').select('*').order('name');
        finalSizes = newSizes;
      }

      let finalSettings = settings;
      if (!errSettings && !settings) {
        await supabase.from('invoice_settings').insert([{ id: 1, ...toSnakeCase(initialInvoiceSettings) }]);
        const { data: newSettings } = await supabase.from('invoice_settings').select('*').eq('id', 1).single();
        finalSettings = newSettings;
      }

      const parsedSettings = finalSettings ? toCamelCase(finalSettings) : initialInvoiceSettings;

      const newState = {
        clients: (clients || []).map(toCamelCase),
        drivers: (drivers || []).map(toCamelCase),
        entries: (entries || []).map(toCamelCase),
        payments: (payments || []).map(toCamelCase),
        tankerSizes: (finalSizes && finalSizes.length > 0) ? finalSizes.map(toCamelCase) : initialTankerSizes,
        invoiceSettings: { ...initialInvoiceSettings, ...parsedSettings },
        lastAutoInvoiceDate: parsedSettings.lastAutoInvoiceDate || null,
        isLoading: false,
        error: null
      };

      set(newState);
      setLocalData(get()); // Save fresh data locally
    } catch (err: any) {
      console.warn("Failed to fetch live data, relying on local cache:", err.message);
      set({ isOnline: false, isLoading: false });
    }
  },

  // --- OFFLINE-FIRST CRUD OPERATIONS ---
  
  _queueOperation: (op: SyncOperation) => {
    set(state => {
      const newState = { ...state, syncQueue: [...state.syncQueue, op] };
      setLocalData(newState);
      return newState;
    });
    get().processSyncQueue(); // Attempt sync immediately
  },

  addClient: (client) => {
    set(state => {
      const newState = { ...state, clients: [...state.clients, client] };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'clients', action: 'INSERT', recordId: client.id, data: client });
  },
  updateClient: (id, data) => {
    set(state => {
      const newState = { ...state, clients: state.clients.map(c => c.id === id ? { ...c, ...data } : c) };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'clients', action: 'UPDATE', recordId: id, data });
  },
  deleteClient: (id) => {
    set(state => {
      const newState = { ...state, clients: state.clients.filter(c => c.id !== id) };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'clients', action: 'DELETE', recordId: id });
  },

  addDriver: (driver) => {
    set(state => {
      const newState = { ...state, drivers: [...state.drivers, driver] };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'drivers', action: 'INSERT', recordId: driver.id, data: driver });
  },
  updateDriver: (id, data) => {
    set(state => {
      const newState = { ...state, drivers: state.drivers.map(d => d.id === id ? { ...d, ...data } : d) };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'drivers', action: 'UPDATE', recordId: id, data });
  },
  deleteDriver: (id) => {
    set(state => {
      const newState = { ...state, drivers: state.drivers.filter(d => d.id !== id) };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'drivers', action: 'DELETE', recordId: id });
  },

  addEntry: (entry) => {
    set(state => {
      const newState = { ...state, entries: [entry, ...state.entries] };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'entries', action: 'INSERT', recordId: entry.id, data: entry });
  },
  addBulkEntries: (newEntries) => {
    set(state => {
      const newState = { ...state, entries: [...newEntries, ...state.entries] };
      setLocalData(newState);
      return newState;
    });
    // Queue each entry individually for robust syncing
    newEntries.forEach(entry => {
      get()._queueOperation({ id: generateId(), table: 'entries', action: 'INSERT', recordId: entry.id, data: entry });
    });
  },
  deleteEntry: (id) => {
    set(state => {
      const newState = { ...state, entries: state.entries.filter(e => e.id !== id) };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'entries', action: 'DELETE', recordId: id });
  },

  addPayment: (payment) => {
    set(state => {
      const newState = { ...state, payments: [payment, ...state.payments] };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'payments', action: 'INSERT', recordId: payment.id, data: payment });
  },
  deletePayment: (id) => {
    set(state => {
      const newState = { ...state, payments: state.payments.filter(p => p.id !== id) };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'payments', action: 'DELETE', recordId: id });
  },

  addTankerSize: (size) => {
    set(state => {
      const newState = { ...state, tankerSizes: [...state.tankerSizes, size] };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'tanker_sizes', action: 'INSERT', recordId: size.id, data: size });
  },
  updateTankerSize: (id, size) => {
    set(state => {
      const newState = { ...state, tankerSizes: state.tankerSizes.map(s => s.id === id ? { ...s, ...size } : s) };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'tanker_sizes', action: 'UPDATE', recordId: id, data: size });
  },
  deleteTankerSize: (id) => {
    set(state => {
      const newState = { ...state, tankerSizes: state.tankerSizes.filter(s => s.id !== id) };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'tanker_sizes', action: 'DELETE', recordId: id });
  },

  updateInvoiceSettings: (settings) => {
    set(state => {
      const newState = { ...state, invoiceSettings: { ...state.invoiceSettings, ...settings } };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'invoice_settings', action: 'UPDATE', recordId: '1', data: { id: 1, ...settings } });
  },
  setLastAutoInvoiceDate: (date) => {
    set(state => {
      const newState = { ...state, lastAutoInvoiceDate: date };
      setLocalData(newState);
      return newState;
    });
    get()._queueOperation({ id: generateId(), table: 'invoice_settings', action: 'UPDATE', recordId: '1', data: { id: 1, last_auto_invoice_date: date } });
  },
}));
