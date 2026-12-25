import { Link } from 'react-router-dom';
import { EmptyState } from '../components/UI';

export function NotFoundPage() {
  return (
    <EmptyState title="Page not found">
      The requested page does not exist. <Link to="/">Return to the overview</Link>.
    </EmptyState>
  );
}
