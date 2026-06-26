'use client';
// Scanner Page — the heart of the system.
// Staff scan a barcode (USB scanner types it as keystrokes,
// phone camera uses the device's camera API) and we instantly
// show what the item is and let them issue or return it.

import { useState, useRef, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Scan, CheckCircle, XCircle, BookOpen, Monitor, ArrowDownCircle, ArrowUpCircle } from 'lucide-react';

type ScanResult = {
  type: 'BOOK' | 'ASSET';
  id: string;
  barcode: string;
  status: string;
  book?: { title: string; subject: string; grade?: { name: string }; replacementCost: number };
  name?: string;
  category?: string;
  currentHolder?: { firstName: string; lastName: string; studentNumber?: string; employeeNumber?: string } | null;
  holderType?: 'STUDENT' | 'TEACHER' | null;
  issuedAt?: string;
};

export default function ScannerPage() {
  const [barcode, setBarcode]       = useState('');
  const [result, setResult]         = useState<ScanResult | null>(null);
  const [feedback, setFeedback]     = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [recipientId, setRecipientId] = useState('');
  const [recipientType, setRecipientType] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-focus the barcode input so USB scanner works immediately
  useEffect(() => { inputRef.current?.focus(); }, []);

  // Lookup mutation — fires when barcode is submitted
  const lookupMutation = useMutation({
    mutationFn: (bc: string) => api.post('/scanner/lookup', { barcode: bc }).then(r => r.data),
    onSuccess: (data) => {
      setResult(data);
      setFeedback(null);
      // Beep sound feedback (works in most browsers)
      try { new Audio('/beep.mp3').play(); } catch {}
    },
    onError: () => {
      setResult(null);
      setFeedback({ type: 'error', message: `No item found for barcode: ${barcode}` });
    },
  });

  // Issue mutation
  const issueMutation = useMutation({
    mutationFn: () => api.post('/scanner/issue', {
      barcode: result!.barcode, recipientId, recipientType,
    }).then(r => r.data),
    onSuccess: () => {
      setFeedback({ type: 'success', message: `Item issued successfully!` });
      setResult(null); setBarcode(''); setRecipientId('');
      inputRef.current?.focus();
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err.response?.data?.error || 'Failed to issue item.' });
    },
  });

  // Return mutation
  const returnMutation = useMutation({
    mutationFn: () => api.post('/scanner/return', { barcode: result!.barcode }).then(r => r.data),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Item returned successfully!' });
      setResult(null); setBarcode('');
      inputRef.current?.focus();
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err.response?.data?.error || 'Failed to process return.' });
    },
  });

  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcode.trim()) return;
    lookupMutation.mutate(barcode.trim());
  };

  const statusColor: Record<string, string> = {
    AVAILABLE: 'bg-green-100 text-green-800',
    ISSUED:    'bg-blue-100  text-blue-800',
    LOST:      'bg-red-100   text-red-800',
    DAMAGED:   'bg-orange-100 text-orange-800',
  };

  return (
    <div className="max-w-xl mx-auto space-y-5">

      {/* Page header */}
      <div>
        <h1 className="text-2xl font-black text-slate-900">Scanner</h1>
        <p className="text-sm text-slate-500">Scan a barcode to issue or return a book or asset</p>
      </div>

      {/* Barcode input — auto-receives USB scanner keystrokes */}
      <form onSubmit={handleScan} className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
        <label className="block text-sm font-semibold text-slate-700 mb-2">
          <Scan size={14} className="inline mr-1" />
          Barcode
        </label>
        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            value={barcode}
            onChange={e => setBarcode(e.target.value)}
            placeholder="Scan or type barcode…"
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500"
            autoComplete="off"
          />
          <button type="submit" disabled={lookupMutation.isPending}
            className="px-5 py-2.5 bg-teal-600 text-white rounded-xl text-sm font-semibold hover:bg-teal-700 disabled:opacity-50 transition-colors">
            {lookupMutation.isPending ? '...' : 'Lookup'}
          </button>
        </div>
        <p className="text-xs text-slate-400 mt-2">USB scanners type the barcode automatically. Press Enter or click Lookup.</p>
      </form>

      {/* Feedback banner */}
      {feedback && (
        <div className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium
          ${feedback.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
          {feedback.type === 'success' ? <CheckCircle size={16} /> : <XCircle size={16} />}
          {feedback.message}
        </div>
      )}

      {/* Scan result card */}
      {result && (
        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm space-y-4">

          {/* Item details */}
          <div className="flex items-start gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0
              ${result.type === 'BOOK' ? 'bg-teal-50' : 'bg-purple-50'}`}>
              {result.type === 'BOOK'
                ? <BookOpen size={18} className="text-teal-600" />
                : <Monitor   size={18} className="text-purple-600" />
              }
            </div>
            <div className="flex-1">
              <div className="font-bold text-slate-900">
                {result.book?.title || result.name}
              </div>
              <div className="text-sm text-slate-500">
                {result.book?.subject || result.category} · {result.book?.grade?.name || ''}
              </div>
              <div className="text-xs text-slate-400 font-mono mt-0.5">{result.barcode}</div>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${statusColor[result.status] || 'bg-slate-100 text-slate-700'}`}>
              {result.status}
            </span>
          </div>

          {/* Current holder */}
          {result.currentHolder && (
            <div className="bg-blue-50 rounded-xl p-3 text-sm">
              <span className="font-semibold text-blue-800">Currently held by: </span>
              <span className="text-blue-700">
                {result.currentHolder.firstName} {result.currentHolder.lastName}
                {result.currentHolder.studentNumber ? ` (${result.currentHolder.studentNumber})` : ''}
              </span>
              {result.issuedAt && (
                <span className="text-blue-500 ml-2">· since {new Date(result.issuedAt).toLocaleDateString('en-ZA')}</span>
              )}
            </div>
          )}

          {/* Replacement cost */}
          {result.book?.replacementCost && (
            <div className="text-xs text-slate-500">
              Replacement cost: <strong>R{Number(result.book.replacementCost).toLocaleString()}</strong>
            </div>
          )}

          {/* Actions */}
          <div className="pt-2 border-t border-slate-100">
            {result.status === 'AVAILABLE' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">Recipient Type</label>
                    <select value={recipientType} onChange={e => setRecipientType(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm">
                      <option value="STUDENT">Student</option>
                      <option value="TEACHER">Teacher</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">Recipient ID</label>
                    <input type="text" value={recipientId} onChange={e => setRecipientId(e.target.value)}
                      placeholder="Enter ID…"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
                  </div>
                </div>
                <button onClick={() => issueMutation.mutate()} disabled={!recipientId || issueMutation.isPending}
                  className="w-full py-2.5 bg-teal-600 text-white rounded-xl text-sm font-semibold hover:bg-teal-700 disabled:opacity-40 transition-colors flex items-center justify-center gap-2">
                  <ArrowDownCircle size={16} /> Issue Item
                </button>
              </div>
            ) : result.status === 'ISSUED' ? (
              <button onClick={() => returnMutation.mutate()} disabled={returnMutation.isPending}
                className="w-full py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 disabled:opacity-40 transition-colors flex items-center justify-center gap-2">
                <ArrowUpCircle size={16} /> Return Item
              </button>
            ) : (
              <p className="text-sm text-slate-500 text-center">This item cannot be issued (status: {result.status})</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
