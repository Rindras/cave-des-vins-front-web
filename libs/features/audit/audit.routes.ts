import { API_PATHS } from '@cave/core';
import { DATE_RANGE_FILTERS, type ResourceDefinition, resourceRoutes } from '@cave/crud';
import type { AuditLog } from '@cave/domain';

/** Read-only by construction: the definition declares neither a form nor actions. */
const AUDIT_LOGS: ResourceDefinition<AuditLog> = {
  endpoint: API_PATHS.auditLogs,
  title: $localize`Audit logs`,
  singular: $localize`audit entry`,
  defaultSort: 'serverTimestamp,desc',
  columns: [
    { key: 'serverTimestamp', label: $localize`Date`, format: 'datetime', sortable: true },
    { key: 'userName', label: $localize`User` },
    { key: 'action', label: $localize`Action`, format: 'code' },
    { key: 'entityType', label: $localize`Record type`, format: 'code' },
    { key: 'entityId', label: $localize`Record ID` },
    { key: 'deviceName', label: $localize`Device` },
    { key: 'syncStatus', label: $localize`Synchronization`, format: 'status' },
  ],
  filters: [
    ...DATE_RANGE_FILTERS,
    { key: 'user', label: $localize`User`, type: 'text' },
    { key: 'action', label: $localize`Action`, type: 'text' },
    { key: 'entityType', label: $localize`Record type`, type: 'text' },
    { key: 'device', label: $localize`Device`, type: 'text' },
  ],
  sections: [
    {
      title: $localize`Operation`,
      rows: [
        { key: 'userName', label: $localize`User` },
        { key: 'action', label: $localize`Action`, format: 'code' },
        { key: 'entityType', label: $localize`Record type`, format: 'code' },
        { key: 'entityId', label: $localize`Record ID` },
        { key: 'clientTimestamp', label: $localize`Time on the device`, format: 'datetime' },
        { key: 'serverTimestamp', label: $localize`Time on the server`, format: 'datetime' },
        { key: 'operationUuid', label: $localize`Operation UUID` },
        { key: 'deviceName', label: $localize`Device` },
      ],
    },
  ],
  related: [
    {
      title: $localize`Changes`,
      rows: changesOf,
      columns: [
        { key: 'id', label: $localize`Field` },
        { key: 'previous', label: $localize`Previous value` },
        { key: 'current', label: $localize`New value` },
      ],
    },
  ],
};

function changesOf({ previousValues = {}, newValues = {} }: AuditLog) {
  const text = (value: unknown) => (typeof value === 'object' && value ? JSON.stringify(value) : value);
  return [...new Set([...Object.keys(previousValues), ...Object.keys(newValues)])].map((id) => ({
    id,
    previous: text(previousValues[id]),
    current: text(newValues[id]),
  }));
}

export default resourceRoutes(AUDIT_LOGS);
