import type { Metadata } from 'next';
import { FeedbackManagementView } from '@/features/feedback';

export const metadata: Metadata = {
  title: 'Patient Feedback',
};

export default function FeedbackPage() {
  return <FeedbackManagementView />;
}
