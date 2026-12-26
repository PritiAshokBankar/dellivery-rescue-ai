'use client';
import { createContext, useContext } from 'react';
export interface Me { id: string; name: string; email: string; role: 'ADMIN' | 'SUPERVISOR' | 'AGENT' }
export const MeCtx = createContext<Me | null>(null);
export const useMe = () => useContext(MeCtx)!;
