import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Multimodal Telemetry & CPGRAMS — CivicPulse',
  description:
    'Live LoRaWAN/NB-IoT drain and pressure sensors, vehicle corridor scans, SMS/IVR intake, and CPGRAMS PGRS synchronization.',
};

export default function TelemetryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
