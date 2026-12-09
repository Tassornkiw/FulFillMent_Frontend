import { APP_CONFIG } from '../config/app';

export default function EnvironmentBadge() {
  if (APP_CONFIG.ENVIRONMENT === 'production') return null;
  const label = APP_CONFIG.ENVIRONMENT === 'uat' ? 'UAT' : 'LOCAL';
  return <span className={`environment-badge environment-${APP_CONFIG.ENVIRONMENT}`} aria-label={`Environment: ${label}`}>{label}</span>;
}
