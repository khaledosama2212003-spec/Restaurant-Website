import { useCallback, useEffect, useState } from 'react';
import {
  apiCloseCashierShift,
  apiDeletePosExtra,
  apiDeletePosTable,
  apiRecordPosDiscount,
  apiRecordPosHold,
  apiRecordPosTransfer,
  apiRecordPosVoid,
  apiSavePosExtra,
  apiSavePosOrder,
  apiSavePosSettings,
  apiSavePosTable,
  apiUnlockCashierShift,
  apiVerifyManagerPassword,
  DEFAULT_POS_SETTINGS,
  fetchPosState,
} from './posApi';
import {
  PosExtra,
  PosOrder,
  PosSettings,
  PosShiftClosing,
  PosState,
  PosTable,
} from './posTypes';

const EMPTY_STATE: PosState = {
  tables: [],
  extras: [],
  orders: [],
  voidLogs: [],
  holdLogs: [],
  discountLogs: [],
  transferLogs: [],
  closings: [],
  settings: DEFAULT_POS_SETTINGS,
  shiftLocks: {},
};

export function usePosData(enabled = true) {
  const [state, setState] = useState<PosState>(EMPTY_STATE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const res = await fetchPosState();
    if (res.ok) {
      setState(res.state);
      setError('');
    } else {
      setError(res.error);
    }
    setLoading(false);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [enabled, refresh]);

  const saveTable = useCallback(async (table: Partial<PosTable>) => {
    const res = await apiSavePosTable(table);
    if (res.ok) {
      await refresh();
    }
    return res;
  }, [refresh]);

  const deleteTable = useCallback(async (id: string) => {
    const res = await apiDeletePosTable(id);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const saveExtra = useCallback(async (extra: Partial<PosExtra>) => {
    const res = await apiSavePosExtra(extra);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const deleteExtra = useCallback(async (id: string) => {
    const res = await apiDeletePosExtra(id);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const saveSettings = useCallback(async (settings: Partial<PosSettings>) => {
    const res = await apiSavePosSettings(settings);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const saveOrder = useCallback(async (order: PosOrder, isNew = false) => {
    setState((prev) => {
      const idx = prev.orders.findIndex((o) => o.id === order.id);
      const orders = idx >= 0
        ? prev.orders.map((o, i) => (i === idx ? order : o))
        : [order, ...prev.orders];
      return { ...prev, orders };
    });
    const res = await apiSavePosOrder(order, isNew);
    if (!res.ok) {
      await refresh();
    }
    return res;
  }, [refresh]);

  const recordVoid = useCallback(async (payload: Parameters<typeof apiRecordPosVoid>[0]) => {
    const res = await apiRecordPosVoid(payload);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const recordHold = useCallback(async (payload: Parameters<typeof apiRecordPosHold>[0]) => {
    const res = await apiRecordPosHold(payload);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const recordDiscount = useCallback(async (payload: Parameters<typeof apiRecordPosDiscount>[0]) => {
    const res = await apiRecordPosDiscount(payload);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const recordTransfer = useCallback(async (payload: Parameters<typeof apiRecordPosTransfer>[0]) => {
    const res = await apiRecordPosTransfer(payload);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const verifyManager = useCallback(async (password: string) => {
    return apiVerifyManagerPassword(password);
  }, []);

  const closeShift = useCallback(async (closing: PosShiftClosing) => {
    const res = await apiCloseCashierShift(closing);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  const unlockShift = useCallback(async (cashierUid: string) => {
    const res = await apiUnlockCashierShift(cashierUid);
    if (res.ok) await refresh();
    return res;
  }, [refresh]);

  return {
    state,
    loading,
    error,
    refresh,
    saveTable,
    deleteTable,
    saveExtra,
    deleteExtra,
    saveSettings,
    saveOrder,
    recordVoid,
    recordHold,
    recordDiscount,
    recordTransfer,
    verifyManager,
    closeShift,
    unlockShift,
  };
}
