import React, { useState, useMemo } from 'react';
import { useStore } from '../store/useStore';
import { formatCurrency } from '../lib/utils';
import { FileDown, Send, MessageCircle, Mail, FileText, Calendar, List } from 'lucide-react';
import { format, isSameDay, parseISO, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import * as XLSX from 'xlsx-js-style';
import { generateInvoicePDF, generateDateWiseReportPDF } from '../lib/pdfGenerator';

export const Reports = () => {
  const { clients, drivers, entries, invoiceSettings } = useStore();
  
  // Daily Report State
  const [reportDate, setReportDate] = useState(new Date().toISOString().split('T')[0]);
  
  // Date-wise Report State
  const [dateWiseFrom, setDateWiseFrom] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]);
  const [dateWiseTo, setDateWiseTo] = useState(new Date().toISOString().split('T')[0]);
  const [dateWiseClient, setDateWiseClient] = useState('');

  // Custom Range Invoice State
  const [invoiceFromDate, setInvoiceFromDate] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]);
  const [invoiceToDate, setInvoiceToDate] = useState(new Date().toISOString().split('T')[0]);

  // --- 1. Daily Report Logic ---
  const dailyEntries = entries.filter(e => isSameDay(parseISO(e.date), parseISO(reportDate)));
  
  const generateDailySummary = () => {
    let summary = `*Daily Report - ${format(parseISO(reportDate), 'dd MMM yyyy')}*\n\n`;
    clients.forEach(client => {
      const clientEntries = dailyEntries.filter(e => e.clientId === client.id);
      if (clientEntries.length === 0) return;
      summary += `*${client.name}*: ${clientEntries.length} Trips\n`;
      const driverCounts: Record<string, number> = {};
      clientEntries.forEach(e => {
        const driverName = drivers.find(d => d.id === e.driverId)?.name || 'Unknown';
        driverCounts[driverName] = (driverCounts[driverName] || 0) + 1;
      });
      Object.entries(driverCounts).forEach(([name, count]) => {
        summary += `  - ${name}: ${count}\n`;
      });
      summary += '\n';
    });
    return summary;
  };

  const handleWhatsAppShare = () => {
    const text = encodeURIComponent(generateDailySummary());
    window.open(`https://wa.me/?text=${text}`, '_blank');
  };

  const handleEmailShare = () => {
    const subject = encodeURIComponent(`Daily Water Supply Report - ${reportDate}`);
    const body = encodeURIComponent(generateDailySummary());
    window.open(`mailto:?subject=${subject}&body=${body}`, '_blank');
  };

  // --- 2. Date-wise Trip Report Logic ---
  const groupedData = useMemo(() => {
    const start = startOfDay(parseISO(dateWiseFrom));
    const end = endOfDay(parseISO(dateWiseTo));

    const filtered = entries.filter(e => {
      const d = parseISO(e.date);
      const inRange = d >= start && d <= end;
      const matchClient = dateWiseClient ? e.clientId === dateWiseClient : true;
      return inRange && matchClient;
    });

    const groups: Record<string, { date: string, dateObj: Date, clientId: string, clientName: string, driverId: string, driverName: string, type: string, count: number, rate: number, total: number }> = {};

    filtered.forEach(e => {
      const dateStr = format(parseISO(e.date), 'dd-MM-yyyy');
      const key = `${dateStr}_${e.clientId}_${e.driverId}_${e.type}`;

      if (!groups[key]) {
        groups[key] = {
          date: dateStr,
          dateObj: parseISO(e.date),
          clientId: e.clientId,
          clientName: clients.find(c => c.id === e.clientId)?.name || 'Unknown',
          driverId: e.driverId,
          driverName: drivers.find(d => d.id === e.driverId)?.name || 'Unknown',
          type: e.type,
          count: 0,
          rate: e.price,
          total: 0
        };
      }
      groups[key].count += 1;
      groups[key].total += e.price;
    });

    return Object.values(groups).sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());
  }, [entries, dateWiseFrom, dateWiseTo, dateWiseClient, clients, drivers]);

  const getDateWiseFileName = (ext: string) => {
    const client = clients.find(c => c.id === dateWiseClient);
    const prefix = client ? client.name.replace(/[^a-zA-Z0-9]/g, '') : 'AllClients';
    return `${prefix}_Datewise_${format(parseISO(dateWiseFrom), 'dd-MM-yy')}to${format(parseISO(dateWiseTo), 'dd-MM-yy')}.${ext}`;
  };

  const handleExportDateWiseExcel = () => {
    const wb = XLSX.utils.book_new();
    const headerRow = dateWiseClient 
      ? ['Date', 'Driver', 'Type', 'Trips', 'Rate (Rs)', 'Total Amount (Rs)']
      : ['Date', 'Client', 'Driver', 'Type', 'Trips', 'Rate (Rs)', 'Total Amount (Rs)'];
    
    const dataRows = groupedData.map(g => {
      if (dateWiseClient) {
        return [g.date, g.driverName, g.type, g.count, g.rate, g.total];
      } else {
        return [g.date, g.clientName, g.driverName, g.type, g.count, g.rate, g.total];
      }
    });

    const grandTotal = groupedData.reduce((sum, g) => sum + g.total, 0);
    const totalTrips = groupedData.reduce((sum, g) => sum + g.count, 0);
    
    const totalRow = dateWiseClient
      ? ['TOTAL', '', '', totalTrips, '', grandTotal]
      : ['TOTAL', '', '', '', totalTrips, '', grandTotal];

    const ws = XLSX.utils.aoa_to_sheet([headerRow, ...dataRows, totalRow]);

    const borderAll = {
      top: { style: "thin", color: { rgb: "CCCCCC" } },
      bottom: { style: "thin", color: { rgb: "CCCCCC" } },
      left: { style: "thin", color: { rgb: "CCCCCC" } },
      right: { style: "thin", color: { rgb: "CCCCCC" } }
    };

    // Style Headers (Bold + Center)
    const cols = dateWiseClient ? ['A', 'B', 'C', 'D', 'E', 'F'] : ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    cols.forEach(col => {
      if(ws[`${col}1`]) {
        ws[`${col}1`].s = { 
          font: { bold: true, color: { rgb: "FFFFFF" } }, 
          fill: { fgColor: { rgb: "3B82F6" } },
          alignment: { horizontal: "center", vertical: "center" },
          border: borderAll
        };
      }
    });

    // Style Data Rows (Center)
    dataRows.forEach((row, rIdx) => {
      const rowIndex = rIdx + 2;
      cols.forEach(col => {
        if(ws[`${col}${rowIndex}`]) {
          ws[`${col}${rowIndex}`].s = { 
            alignment: { horizontal: "center", vertical: "center" },
            border: borderAll
          };
        }
      });
    });

    // Style Total Row (Bold + Center)
    const totalRowIdx = dataRows.length + 2;
    cols.forEach(col => {
      if(ws[`${col}${totalRowIdx}`]) {
        ws[`${col}${totalRowIdx}`].s = { 
          font: { bold: true, color: { rgb: "111827" } }, 
          fill: { fgColor: { rgb: "F3F4F6" } },
          alignment: { horizontal: "center", vertical: "center" },
          border: borderAll
        };
      }
    });

    ws['!cols'] = dateWiseClient 
      ? [{ wch: 15 }, { wch: 20 }, { wch: 15 }, { wch: 10 }, { wch: 15 }, { wch: 15 }]
      : [{ wch: 15 }, { wch: 20 }, { wch: 20 }, { wch: 15 }, { wch: 10 }, { wch: 15 }, { wch: 15 }];

    XLSX.utils.book_append_sheet(wb, ws, "Date-wise Report");
    XLSX.writeFile(wb, getDateWiseFileName('xlsx'));
  };

  const handleExportDateWisePDF = () => {
    const clientName = dateWiseClient ? clients.find(c => c.id === dateWiseClient)?.name || null : null;
    const doc = generateDateWiseReportPDF(groupedData, invoiceSettings, dateWiseFrom, dateWiseTo, clientName);
    doc.save(getDateWiseFileName('pdf'));
  };

  const handleEmailDateWise = () => {
    handleExportDateWiseExcel();
    handleExportDateWisePDF();

    const client = clients.find(c => c.id === dateWiseClient);
    const subject = encodeURIComponent(`Date-wise Trip Report: ${format(parseISO(dateWiseFrom), 'dd MMM')} to ${format(parseISO(dateWiseTo), 'dd MMM')}`);
    const body = encodeURIComponent(`Hello,\n\nPlease find the Date-wise Trip Report for the selected period.\n\n(Note: The PDF and Excel files have been downloaded to your device. Please attach them to this email manually.)\n\nRegards,\n${invoiceSettings.companyName}`);
    const emailTo = client?.email || '';
    const cc = invoiceSettings.ccEmails ? `&cc=${encodeURIComponent(invoiceSettings.ccEmails)}` : '';
    
    window.open(`mailto:${emailTo}?subject=${subject}&body=${body}${cc}`, '_blank');
  };

  // --- 3. Custom Range Invoice Logic ---
  const getClientRangeData = (clientId: string) => {
    const start = startOfDay(parseISO(invoiceFromDate));
    const end = endOfDay(parseISO(invoiceToDate));
    
    return entries.filter(e => 
      e.clientId === clientId && 
      isWithinInterval(parseISO(e.date), { start, end })
    ).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  };

  const getPeriodLabel = () => {
    return `${format(parseISO(invoiceFromDate), 'dd MMM')} to ${format(parseISO(invoiceToDate), 'dd MMM yyyy')}`;
  };

  const getInvoiceFileName = (clientName: string, ext: string) => {
    const safeName = clientName.replace(/[^a-zA-Z0-9]/g, '');
    return `${safeName}_Invoice_${format(parseISO(invoiceFromDate), 'dd-MM-yy')}to${format(parseISO(invoiceToDate), 'dd-MM-yy')}.${ext}`;
  };

  const handleExportExcel = (clientId: string) => {
    const client = clients.find(c => c.id === clientId);
    if (!client) return;
    const clientEntries = getClientRangeData(clientId);

    const wb = XLSX.utils.book_new();

    const titleRow = [`INVOICE - ${client.name.toUpperCase()}`, '', '', '', ''];
    const periodRow = [`Billing Period: ${getPeriodLabel()}`, '', '', '', ''];
    const emptyRow = ['', '', '', '', ''];
    const headerRow = ['Date', 'Time', 'Driver', 'Type', 'Amount (Rs)'];

    const dataRows = clientEntries.map(e => [
      format(parseISO(e.date), 'dd-MM-yyyy'),
      format(parseISO(e.date), 'hh:mm a'),
      drivers.find(d => d.id === e.driverId)?.name || 'Unknown',
      e.type,
      e.price
    ]);

    const totalAmount = clientEntries.reduce((sum, e) => sum + e.price, 0);
    const totalRow = ['TOTAL', '', '', '', totalAmount];

    const wsData = [titleRow, periodRow, emptyRow, headerRow, ...dataRows, totalRow];
    const ws = XLSX.utils.aoa_to_sheet(wsData);

    const borderAll = {
      top: { style: "thin", color: { rgb: "CCCCCC" } },
      bottom: { style: "thin", color: { rgb: "CCCCCC" } },
      left: { style: "thin", color: { rgb: "CCCCCC" } },
      right: { style: "thin", color: { rgb: "CCCCCC" } }
    };

    ws['A1'].s = { font: { bold: true, sz: 14, color: { rgb: "6B7280" } }, alignment: { horizontal: "center", vertical: "center" } };
    ws['A2'].s = { font: { italic: true, sz: 11, color: { rgb: "4B5563" } }, alignment: { horizontal: "center", vertical: "center" } };

    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } }
    ];

    const cols = ['A', 'B', 'C', 'D', 'E'];
    cols.forEach(col => {
      if(ws[`${col}4`]) {
        ws[`${col}4`].s = { 
          font: { bold: true, color: { rgb: "FFFFFF" } }, 
          fill: { fgColor: { rgb: "3B82F6" } }, 
          alignment: { horizontal: "center", vertical: "center" }, 
          border: borderAll 
        };
      }
    });

    dataRows.forEach((row, rIdx) => {
      const rowIndex = rIdx + 5;
      cols.forEach((col, cIdx) => {
        if(ws[`${col}${rowIndex}`]) {
          ws[`${col}${rowIndex}`].s = { 
            alignment: { horizontal: "center", vertical: "center" }, 
            border: borderAll 
          };
        }
      });
    });

    const totalRowIdx = dataRows.length + 5;
    cols.forEach((col, cIdx) => {
      if(ws[`${col}${totalRowIdx}`]) {
        ws[`${col}${totalRowIdx}`].s = { 
          font: { bold: true, sz: 12, color: { rgb: "111827" } }, 
          fill: { fgColor: { rgb: "F3F4F6" } }, 
          alignment: { horizontal: "center", vertical: "center" }, 
          border: borderAll 
        };
      }
    });
    
    ws['!merges'].push({ s: { r: totalRowIdx - 1, c: 0 }, e: { r: totalRowIdx - 1, c: 3 } });
    ws['!cols'] = [{ wch: 15 }, { wch: 12 }, { wch: 25 }, { wch: 15 }, { wch: 15 }];

    XLSX.utils.book_append_sheet(wb, ws, "Invoice");
    XLSX.writeFile(wb, getInvoiceFileName(client.name, 'xlsx'));
  };

  const handleExportPDF = (clientId: string) => {
    const client = clients.find(c => c.id === clientId);
    if (!client) return;
    const clientEntries = getClientRangeData(clientId);
    
    const doc = generateInvoicePDF(client, clientEntries, invoiceSettings, getPeriodLabel(), drivers);
    doc.save(getInvoiceFileName(client.name, 'pdf'));
  };

  const handleSimulateEmail = (clientId: string) => {
    const client = clients.find(c => c.id === clientId);
    if(!client) return;
    
    handleExportPDF(clientId);
    handleExportExcel(clientId);

    const subject = encodeURIComponent(`Invoice for period ${getPeriodLabel()}`);
    const body = encodeURIComponent(`Dear ${client.name},\n\nPlease find attached the invoice for the period ${getPeriodLabel()}.\n\n(Note: The PDF and Excel files have been downloaded. Please attach them manually to this email.)\n\nRegards,\n${invoiceSettings.companyName}`);
    const cc = invoiceSettings.ccEmails ? `&cc=${encodeURIComponent(invoiceSettings.ccEmails)}` : '';
    window.open(`mailto:${client.email}?subject=${subject}&body=${body}${cc}`, '_blank');
  };

  return (
    <div className="space-y-8">
      {/* 1. Daily Report Section */}
      <section className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-800">Daily Report</h2>
            <p className="text-gray-500 text-sm">Summary of trips for a specific day.</p>
          </div>
          <div className="flex items-center gap-3">
             <input 
               type="date" 
               value={reportDate} 
               onChange={(e) => setReportDate(e.target.value)} 
               className="border rounded-lg p-2 text-sm"
             />
             <button onClick={handleWhatsAppShare} className="p-2 bg-green-500 text-white rounded-lg hover:bg-green-600" title="Share via WhatsApp">
               <MessageCircle className="w-5 h-5" />
             </button>
             <button onClick={handleEmailShare} className="p-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600" title="Share via Email">
               <Mail className="w-5 h-5" />
             </button>
          </div>
        </div>
        <div className="bg-gray-50 p-4 rounded-lg font-mono text-sm whitespace-pre-wrap border border-gray-200">
          {dailyEntries.length > 0 ? generateDailySummary() : "No trips recorded for this date."}
        </div>
      </section>

      {/* 2. Date-wise Trip Report Section */}
      <section className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center mb-6 gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
              <List className="w-5 h-5 text-blue-600" /> Date-wise Trip Report
            </h2>
            <p className="text-gray-500 text-sm">Detailed breakdown of trips grouped by date, driver, and type.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 bg-gray-50 p-2 rounded-lg border border-gray-200">
             <select
               value={dateWiseClient}
               onChange={(e) => setDateWiseClient(e.target.value)}
               className="border rounded p-1.5 text-sm bg-white"
             >
               <option value="">All Clients</option>
               {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
             </select>
             <div className="flex items-center gap-2">
               <input
                 type="date"
                 value={dateWiseFrom}
                 onChange={(e) => setDateWiseFrom(e.target.value)}
                 className="border rounded p-1.5 text-sm bg-white"
               />
               <span className="text-gray-400 text-sm">to</span>
               <input
                 type="date"
                 value={dateWiseTo}
                 onChange={(e) => setDateWiseTo(e.target.value)}
                 className="border rounded p-1.5 text-sm bg-white"
               />
             </div>
             
             <div className="flex gap-1">
               <button
                 onClick={handleExportDateWiseExcel}
                 className="p-1.5 bg-green-50 text-green-600 hover:bg-green-100 rounded border border-green-200 flex items-center gap-1 text-sm font-medium px-2"
                 title="Download Excel"
               >
                 <FileDown className="w-4 h-4" /> Excel
               </button>
               <button
                 onClick={handleExportDateWisePDF}
                 className="p-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded border border-red-200 flex items-center gap-1 text-sm font-medium px-2"
                 title="Download PDF"
               >
                 <FileText className="w-4 h-4" /> PDF
               </button>
               <button
                 onClick={handleEmailDateWise}
                 className="p-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded border border-blue-200 flex items-center gap-1 text-sm font-medium px-2"
                 title="Email Report (Downloads files to attach)"
               >
                 <Mail className="w-4 h-4" /> Email
               </button>
             </div>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[400px] overflow-y-auto border rounded-lg">
          <table className="w-full text-left text-sm whitespace-nowrap text-center">
            <thead className="bg-gray-50 text-gray-500 sticky top-0 shadow-sm">
              <tr>
                <th className="px-4 py-3 font-medium text-center">Date</th>
                {!dateWiseClient && <th className="px-4 py-3 font-medium text-center">Client</th>}
                <th className="px-4 py-3 font-medium text-center">Driver</th>
                <th className="px-4 py-3 font-medium text-center">Type</th>
                <th className="px-4 py-3 font-medium text-center">Calculation</th>
                <th className="px-4 py-3 font-medium text-center">Total Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {groupedData.map((g, idx) => {
                return (
                  <tr key={idx} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-900 font-medium">{g.date}</td>
                    {!dateWiseClient && <td className="px-4 py-3 text-gray-600">{g.clientName}</td>}
                    <td className="px-4 py-3 text-gray-600">{g.driverName}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs font-medium">{g.type}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {g.count} trips × {formatCurrency(g.rate)}
                    </td>
                    <td className="px-4 py-3 font-bold text-gray-900">{formatCurrency(g.total)}</td>
                  </tr>
                );
              })}
              {groupedData.length === 0 && (
                <tr>
                  <td colSpan={dateWiseClient ? 5 : 6} className="px-4 py-8 text-center text-gray-500">
                    No trips found for the selected criteria.
                  </td>
                </tr>
              )}
            </tbody>
            {groupedData.length > 0 && (
              <tfoot className="bg-gray-50 font-bold sticky bottom-0 shadow-[0_-1px_2px_rgba(0,0,0,0.05)]">
                <tr>
                  <td className="px-4 py-3 text-gray-900 text-center" colSpan={!dateWiseClient ? 4 : 3}>GRAND TOTAL</td>
                  <td className="px-4 py-3 text-blue-600 text-center">{groupedData.reduce((sum, g) => sum + g.count, 0)} Trips</td>
                  <td className="px-4 py-3 text-green-600 text-center">{formatCurrency(groupedData.reduce((sum, g) => sum + g.total, 0))}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* 3. Custom Range Invoice Section */}
      <section className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-800">Custom Invoices</h2>
            <p className="text-gray-500 text-sm">Generate PDF/Excel invoices for any specific date range.</p>
          </div>
          <div className="flex items-center gap-3 bg-gray-50 p-2 rounded-lg border border-gray-200">
             <Calendar className="w-5 h-5 text-gray-400" />
             <div className="flex items-center gap-2">
               <input 
                 type="date" 
                 value={invoiceFromDate} 
                 onChange={(e) => setInvoiceFromDate(e.target.value)} 
                 className="border rounded p-1.5 text-sm bg-white"
                 title="From Date"
               />
               <span className="text-gray-400 text-sm">to</span>
               <input 
                 type="date" 
                 value={invoiceToDate} 
                 onChange={(e) => setInvoiceToDate(e.target.value)} 
                 className="border rounded p-1.5 text-sm bg-white"
                 title="To Date"
               />
             </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                <th className="px-6 py-3 font-medium">Client Name</th>
                <th className="px-6 py-3 font-medium">Total Trips</th>
                <th className="px-6 py-3 font-medium">Total Amount</th>
                <th className="px-6 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {clients.map(client => {
                const clientEntries = getClientRangeData(client.id);
                if (clientEntries.length === 0) return null;
                const totalAmount = clientEntries.reduce((sum, e) => sum + e.price, 0);

                return (
                  <tr key={client.id} className="hover:bg-gray-50">
                    <td className="px-6 py-3 font-medium text-gray-900">{client.name}</td>
                    <td className="px-6 py-3 text-gray-600">{clientEntries.length}</td>
                    <td className="px-6 py-3 font-medium text-gray-900">{formatCurrency(totalAmount)}</td>
                    <td className="px-6 py-3 flex gap-2">
                      <button 
                        onClick={() => handleExportExcel(client.id)}
                        className="p-1.5 text-green-600 hover:bg-green-50 rounded"
                        title="Download Excel"
                      >
                        <FileDown className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleExportPDF(client.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                        title="Download PDF"
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleSimulateEmail(client.id)}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded"
                        title="Send Email (Downloads files to attach)"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {clients.every(c => getClientRangeData(c.id).length === 0) && (
                 <tr><td colSpan={4} className="px-6 py-8 text-center text-gray-500">No data available for this date range.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
