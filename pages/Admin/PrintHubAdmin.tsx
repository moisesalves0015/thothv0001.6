import React, { useState, useEffect } from 'react';
import {
  Landmark,
  Printer,
  Wallet,
  Activity,
  Filter,
} from 'lucide-react';
import { collection, query, onSnapshot, orderBy, limit } from 'firebase/firestore';
import { db } from '../../firebase';
import PrinterStationsAdmin from './PrinterStationsAdmin';
import OrdersAdmin from './OrdersAdmin';
import FinancialAnalytics from './Dashboard/FinancialAnalytics';
import ServiceAnalytics from './Dashboard/ServiceAnalytics';
import GeneralOverview from './Dashboard/GeneralOverview';

type PrintSubTab = 'stations' | 'orders' | 'finance' | 'operations';
type TimeRange = '24h' | '7d' | '30d' | 'all';

const PrintHubAdmin: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<PrintSubTab>('stations');
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [selectedStation, setSelectedStation] = useState<string>('all');

  const [orders, setOrders] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [stations, setStations] = useState<any[]>([]);

  useEffect(() => {
    const unsubOrders = onSnapshot(
      query(collection(db, 'printRequests'), orderBy('timestamp', 'desc'), limit(2000)),
      (snap) => setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const unsubStations = onSnapshot(collection(db, 'printerStations'), (snap) => {
      setStations(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(1000)),
      (snap) => setUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    return () => {
      unsubOrders();
      unsubStations();
      unsubUsers();
    };
  }, []);

  const subTabs: Array<{ id: PrintSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'stations', label: 'Estações Parceiras', icon: <Landmark size={14} /> },
    { id: 'orders', label: 'Pedidos Globais', icon: <Printer size={14} /> },
    { id: 'finance', label: 'Financeiro & Ganhos', icon: <Wallet size={14} /> },
    { id: 'operations', label: 'Fluxo Operacional', icon: <Activity size={14} /> },
  ];

  return (
    <div className="space-y-4 pb-10">
      {/* Operational Sub-Tabs Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {subTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
                activeSubTab === tab.id
                  ? 'bg-[#006c55] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {(activeSubTab === 'finance' || activeSubTab === 'operations') && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              {(['24h', '7d', '30d', 'all'] as TimeRange[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTimeRange(t)}
                  className={`px-2.5 py-1 rounded-md text-[10.5px] font-semibold uppercase transition-colors ${
                    timeRange === t
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="relative">
              <select
                value={selectedStation}
                onChange={(e) => setSelectedStation(e.target.value)}
                className="h-8 pl-3 pr-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 appearance-none cursor-pointer"
              >
                <option value="all">Todas as Gráficas</option>
                {stations.map((s) => (
                  <option key={s.id} value={s.stationId}>
                    {s.name}
                  </option>
                ))}
              </select>
              <Filter
                size={12}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* Active Print Sub-Module */}
      {activeSubTab === 'stations' && <PrinterStationsAdmin />}
      {activeSubTab === 'orders' && <OrdersAdmin />}
      {activeSubTab === 'finance' && (
        <div className="space-y-6">
          <FinancialAnalytics orders={orders} stations={stations} timeRange={timeRange} />
          <GeneralOverview
            orders={orders}
            users={users}
            stations={stations}
            timeRange={timeRange}
            selectedStation={selectedStation}
          />
        </div>
      )}
      {activeSubTab === 'operations' && <ServiceAnalytics orders={orders} />}
    </div>
  );
};

export default PrintHubAdmin;
