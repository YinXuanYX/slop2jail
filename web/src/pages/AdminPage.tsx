import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { StatusBanner } from '../components/ui/StatusBanner';
import { InvitesPanel, type LatestInvite } from '../components/admin/InvitesPanel';
import { MembersPanel } from '../components/admin/MembersPanel';
import { ReportsPanel } from '../components/admin/ReportsPanel';
import { MergePanel } from '../components/admin/MergePanel';
import { GroupConfigPanel } from '../components/admin/GroupConfigPanel';

type AdminSection = 'invites' | 'members' | 'reports' | 'merge' | 'config';

export function AdminPage() {
  const { member } = useApp();
  const [section, setSection] = useState<AdminSection>('invites');
  const [openReportsCount, setOpenReportsCount] = useState<number | undefined>(undefined);
  const [latestInvite, setLatestInvite] = useState<LatestInvite | null>(null);

  if (member?.role !== 'admin') {
    return (
      <div className="space-y-8">
        <PageHeader
          title="Admin"
          description="Restricted to group administrators."
        />
        <StatusBanner
          tone="warning"
          title="Admin access required"
          action={(
            <Link
              to="/dashboard"
              className="app-btn-secondary inline-flex min-h-9 items-center px-3.5 text-xs"
            >
              Back to Dashboard
            </Link>
          )}
        >
          Only group admins can manage invitations, member accounts, moderation reports, duplicate merges, and group
          configuration.
        </StatusBanner>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Admin"
        object="/admin"
        description="Who gets in, what stays up, and how the group is set up."
      />

      <SegmentedControl<AdminSection>
        idPrefix="admin-sections"
        ariaLabel="Admin console sections"
        value={section}
        onChange={setSection}
        options={[
          { value: 'invites', label: 'Invites' },
          { value: 'members', label: 'Members' },
          { value: 'reports', label: 'Reports', count: openReportsCount },
          { value: 'merge', label: 'Merge' },
          { value: 'config', label: 'Group Config' },
        ]}
      />

      <div
        role="tabpanel"
        id={`admin-sections-panel-${section}`}
        aria-labelledby={`admin-sections-tab-${section}`}
      >
        {section === 'invites' && (
          <InvitesPanel latestInvite={latestInvite} onLatestInviteChange={setLatestInvite} />
        )}
        {section === 'members' && <MembersPanel />}
        {section === 'reports' && <ReportsPanel onOpenCountChange={setOpenReportsCount} />}
        {section === 'merge' && <MergePanel />}
        {section === 'config' && <GroupConfigPanel />}
      </div>
    </div>
  );
}
