import React from 'react';
import type { AppointmentStatus, CustomerSegment } from '../../../shared/types';

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending: 'Pending Approval',
  confirmed: 'Confirmed',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No Show',
};

const STATUS_COLORS: Record<AppointmentStatus, string> = {
  pending: 'text-[#8C5B18]',
  confirmed: 'text-[#215C44]',
  in_progress: 'text-[#8C3B4B]',
  completed: 'text-[#292929]',
  cancelled: 'text-[#8A2E2E]',
  no_show: 'text-[#6A4A2F]',
};

const STATUS_CALENDAR_STYLES: Record<AppointmentStatus, string> = {
  pending: 'bg-[#FDF4E7] border-[#E8C996] text-[#7A4D10]',
  confirmed: 'bg-[#ECF6F1] border-[#B8DEC9] text-[#1D543D]',
  in_progress: 'bg-[#F5E1E6] border-[#DFB2BE] text-[#7A2D3C]',
  completed: 'bg-[#F3F1EE] border-[#D9D2C8] text-[#3B3734]',
  cancelled: 'bg-[#FCEEEE] border-[#EAC2C2] text-[#8A2E2E]',
  no_show: 'bg-[#F7F1EB] border-[#DEC9B5] text-[#6A4A2F]',
};

export function getCalendarStatusClass(status: AppointmentStatus): string {
  return STATUS_CALENDAR_STYLES[status] || STATUS_CALENDAR_STYLES.confirmed;
}

export const StatusText: React.FC<{ status: AppointmentStatus; className?: string }> = ({
  status,
  className = '',
}) => (
  <span className={`text-xs font-semibold tracking-[0.01em] whitespace-nowrap ${STATUS_COLORS[status]} ${className}`}>
    {STATUS_LABELS[status]}
  </span>
);

export const SEGMENT_LABELS: Record<CustomerSegment, string> = {
  new: 'New',
  returning: 'Returning',
  vip: 'VIP',
  inactive: 'Inactive',
  no_show_history: 'No-Show History',
};

const SEGMENT_COLORS: Record<CustomerSegment, string> = {
  new: 'text-[#215C44]',
  returning: 'text-[#292929]',
  vip: 'text-[#8C5B18]',
  inactive: 'text-[#6D6762]',
  no_show_history: 'text-[#8A2E2E]',
};

export const SegmentText: React.FC<{ segment: CustomerSegment }> = ({ segment }) => (
  <span className={`text-xs font-semibold whitespace-nowrap ${SEGMENT_COLORS[segment]}`}>
    {SEGMENT_LABELS[segment]}
  </span>
);
