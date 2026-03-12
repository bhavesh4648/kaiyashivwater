import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Users, Truck, FileText, CreditCard, Settings, Waves, Cloud, WifiOff, RefreshCw, CheckCircle2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { AutoInvoiceManager } from './AutoInvoiceManager';
import { useStore } from '../store/useStore';

const navItems = [
  { icon: LayoutDashboard, label: 'Dashboard', path: '/' },
  { icon: Truck, label: 'Entries', path: '/entries' },
  { icon: Users, label: 'Clients & Drivers', path: '/clients' },
  { icon: FileText, label: 'Reports & Invoices', path: '/reports' },
  { icon: CreditCard, label: 'Payments', path: '/payments' },
  { icon: Settings, label: 'Settings', path: '/settings' },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const { isOnline, isSyncing, syncQueue } = useStore();

  const pendingCount = syncQueue.length;

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      <AutoInvoiceManager />
      
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-gray-200 hidden md:flex flex-col flex-shrink-0">
        <div className="p-6 flex items-center gap-3 border-b border-gray-100">
          <div className="bg-gradient-to-br from-blue-500 to-cyan-400 p-2.5 rounded-xl shadow-sm border border-blue-400/50">
            <Waves className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-blue-700 to-cyan-600 tracking-tight">
            KeiYaShiv
          </h1>
        </div>
        
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
                  isActive 
                    ? "bg-blue-50 text-blue-700" 
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                )}
              >
                <Icon className={cn("w-5 h-5", isActive ? "text-blue-600" : "text-gray-400")} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Dynamic System Status Indicator */}
        <div className="p-4 border-t border-gray-100">
          <div className={cn(
            "rounded-lg p-4 flex items-start gap-3 transition-colors", 
            isSyncing ? "bg-blue-50" : !isOnline ? "bg-yellow-50" : pendingCount > 0 ? "bg-orange-50" : "bg-green-50"
          )}>
            {isSyncing ? (
              <RefreshCw className="w-5 h-5 text-blue-600 animate-spin mt-0.5 shrink-0" />
            ) : !isOnline ? (
              <WifiOff className="w-5 h-5 text-yellow-600 mt-0.5 shrink-0" />
            ) : pendingCount > 0 ? (
              <Cloud className="w-5 h-5 text-orange-600 mt-0.5 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-green-600 mt-0.5 shrink-0" />
            )}
            
            <div>
              <p className={cn(
                "text-xs font-bold", 
                isSyncing ? "text-blue-700" : !isOnline ? "text-yellow-700" : pendingCount > 0 ? "text-orange-700" : "text-green-700"
              )}>
                {isSyncing ? "Syncing Data..." : !isOnline ? "Offline Mode" : pendingCount > 0 ? "Pending Sync" : "Online & Synced"}
              </p>
              <p className={cn(
                "text-xs mt-1 leading-relaxed", 
                isSyncing ? "text-blue-600" : !isOnline ? "text-yellow-600" : pendingCount > 0 ? "text-orange-600" : "text-green-600"
              )}>
                {isSyncing 
                  ? `Pushing ${pendingCount} changes to database.` 
                  : !isOnline 
                  ? `Changes saved locally. Will sync when online. (${pendingCount} pending)` 
                  : pendingCount > 0
                  ? `${pendingCount} changes waiting to sync.`
                  : "All data is securely backed up to the cloud."}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 bg-white border-b border-gray-200 z-50 px-4 py-3 flex items-center justify-between shadow-sm">
         <div className="flex items-center gap-2">
            <div className="bg-gradient-to-br from-blue-500 to-cyan-400 p-1.5 rounded-lg shadow-sm">
              <Waves className="w-5 h-5 text-white" />
            </div>
            <span className="font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-blue-700 to-cyan-600 tracking-tight text-lg">
              KeiYaShiv
            </span>
         </div>
         {/* Mobile Status Indicator */}
         <div className={cn(
            "p-1.5 rounded-full flex items-center gap-1.5 px-2.5", 
            isSyncing ? "bg-blue-100 text-blue-700" : !isOnline ? "bg-yellow-100 text-yellow-700" : pendingCount > 0 ? "bg-orange-100 text-orange-700" : "bg-green-100 text-green-700"
          )}>
           {isSyncing ? (
             <><RefreshCw className="w-4 h-4 animate-spin" /><span className="text-[10px] font-bold">{pendingCount}</span></>
           ) : !isOnline ? (
             <><WifiOff className="w-4 h-4" /><span className="text-[10px] font-bold">{pendingCount}</span></>
           ) : pendingCount > 0 ? (
             <><Cloud className="w-4 h-4" /><span className="text-[10px] font-bold">{pendingCount}</span></>
           ) : (
             <CheckCircle2 className="w-4 h-4" />
           )}
         </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-50 md:p-8 p-4 pt-20 md:pt-8 pb-24 md:pb-8">
        <div className="max-w-7xl mx-auto w-full">
          {children}
        </div>
      </main>
      
      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 flex justify-around p-2 z-50 pb-safe shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
        {navItems.slice(0, 5).map((item) => {
           const Icon = item.icon;
           const isActive = location.pathname === item.path;
           return (
             <Link
               key={item.path}
               to={item.path}
               className={cn(
                 "p-2 rounded-lg flex flex-col items-center min-w-[60px]",
                 isActive ? "text-blue-600" : "text-gray-400"
               )}
             >
               <Icon className="w-6 h-6" />
               <span className="text-[10px] mt-1 font-medium">{item.label.split(' ')[0]}</span>
             </Link>
           );
        })}
      </nav>
    </div>
  );
};
