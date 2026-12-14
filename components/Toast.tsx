'use client';
import { useApp } from '../lib/store';

export default function Toast() {
  const { toast } = useApp();
  if (!toast) return null;
  return <div className="z-toast">{toast}</div>;
}
