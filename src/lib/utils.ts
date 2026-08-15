import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getTargetName(series: { student?: { name: string } | null; group?: { name: string } | null }) {
  return series.student?.name ?? series.group?.name ?? 'Без названия';
}
