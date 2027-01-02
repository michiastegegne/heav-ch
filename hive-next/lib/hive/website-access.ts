import { portfolioWorkspace } from './website';

// The portfolio belongs to one specific studio login. Team roles alone must not grant access.
export function canReadPortfolio(workspace: string, user: string, role: string | undefined) {
  return workspace === portfolioWorkspace && user === 'e170e404-22a6-4819-8ea9-4d34528a456a'
    && (role === 'admin' || role === 'owner');
}
