import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { BookingConfirmationData } from './BookingWizardPage';
import { formatDateDisplay, formatDuration, formatPhoneDisplay, formatPkr, formatTime12h } from '../../../shared/phone';
import { STATUS_LABELS, StatusText } from '../ui/StatusText';

interface BookingConfirmationPageProps {
  data: BookingConfirmationData;
  onManage: (reference: string, phone: string) => void;
  onHome: () => void;
}

export const BookingConfirmationPage: React.FC<BookingConfirmationPageProps> = ({
  data,
  onManage,
  onHome,
}) => {
  const [copied, setCopied] = useState(false);
  const { appointment, salonContact } = data;
  const isConfirmed = appointment.status === 'confirmed';

  const copyRef = async () => {
    try {
      await navigator.clipboard.writeText(appointment.reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-5 sm:px-8 py-14">
      <div className="bg-white rounded-2xl border border-[#E8DFD5] p-8 sm:p-10 shadow-soft space-y-8">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#F5E1E6] text-[#B76E79] flex items-center justify-center mx-auto">
            <Check className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-4xl font-medium text-[#292929]">
            {isConfirmed ? 'Appointment Confirmed' : 'Booking Request Received'}
          </h1>
          <p className="text-sm text-[#595552]">
            {isConfirmed
              ? 'We look forward to welcoming you at Beautique. Please save your booking reference below.'
              : `Your appointment status is ${STATUS_LABELS[appointment.status]}. Our team will review and confirm shortly.`}
          </p>
        </div>

        {/* Reference Box */}
        <div className="rounded-xl bg-[#FFFCF7] border border-[#E8DFD5] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#595552] mb-1">Unique Booking Reference</p>
            <p className="font-mono text-2xl font-medium text-[#292929] tracking-wide">
              {appointment.reference}
            </p>
          </div>
          <button
            type="button"
            onClick={copyRef}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[#E8DFD5] bg-white text-xs font-medium text-[#292929] hover:border-[#B76E79] cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#215C44]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Reference'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm border-b border-[#E8DFD5] pb-6">
          <div>
            <p className="text-xs text-[#595552] mb-0.5">Guest</p>
            <p className="font-medium text-[#292929]">{appointment.customerNameSnapshot}</p>
            <p className="text-xs text-[#595552] tabular-nums">
              {formatPhoneDisplay(appointment.customerPhoneSnapshot)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#595552] mb-0.5">Current Status</p>
            <StatusText status={appointment.status} className="text-sm" />
          </div>
          <div>
            <p className="text-xs text-[#595552] mb-0.5">Date</p>
            <p className="font-medium text-[#292929] tabular-nums">
              {formatDateDisplay(appointment.dateKarachi)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#595552] mb-0.5">Time (Asia/Karachi)</p>
            <p className="font-medium text-[#292929] tabular-nums">
              {formatTime12h(appointment.startTimeKarachi)} – {formatTime12h(appointment.endTimeKarachi)} ({formatDuration(appointment.totalDurationMinutes)})
            </p>
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-[#595552] mb-2">Services</p>
          <ul className="divide-y divide-[#E8DFD5]">
            {appointment.services.map((s) => (
              <li key={s.serviceId} className="py-2 flex justify-between text-sm">
                <span className="text-[#292929]">{s.serviceName}</span>
                <span className="text-[#292929] tabular-nums">{formatPkr(s.pricePkr)}</span>
              </li>
            ))}
          </ul>
          <div className="pt-3 mt-1 border-t border-[#E8DFD5] flex justify-between items-baseline">
            <span className="text-sm font-semibold text-[#292929]">Estimated Total (Pay at Salon)</span>
            <span className="font-serif text-2xl font-semibold text-[#292929] tabular-nums">
              {formatPkr(appointment.totalPricePkr)}
            </span>
          </div>
        </div>

        <div className="text-xs text-[#595552] bg-[#F7F1E8]/60 rounded-lg p-4 space-y-1">
          <p className="font-semibold text-[#292929]">{salonContact.salonName}</p>
          <p>{salonContact.address}, {salonContact.city}</p>
          <p className="tabular-nums">Phone: {formatPhoneDisplay(salonContact.phone)}</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={() => onManage(appointment.reference, appointment.customerPhoneSnapshot)}
            className="flex-1 py-3 px-5 rounded-lg bg-[#B76E79] text-white text-sm font-medium hover:bg-[#9B5661] transition-smooth cursor-pointer"
          >
            Manage My Appointment
          </button>
          <button
            type="button"
            onClick={onHome}
            className="flex-1 py-3 px-5 rounded-lg border border-[#E8DFD5] bg-white text-sm font-medium text-[#292929] hover:border-[#B76E79] transition-smooth cursor-pointer"
          >
            Return to Homepage
          </button>
        </div>
      </div>
    </div>
  );
};
