import type { Metadata } from 'next';
import { AnalysisDashboard } from '@/components/AnalysisDashboard';

export const metadata: Metadata = {
  title: 'Project Analysis — Cueify (cueify.in)',
  description:
    'Live productivity metrics, channel health, multilingual voice distribution, quota guardrails, and integration readiness for Cueify.',
};

export default function AnalysisPage() {
  return <AnalysisDashboard />;
}
