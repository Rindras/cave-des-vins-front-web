import { API_PATHS } from '@cave/core';
import { type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { type Employee, PERMISSIONS } from '@cave/domain';
import { dateOrderValidator } from '@cave/shared';

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: $localize`Active` },
  { value: 'ON_LEAVE', label: $localize`On leave` },
  { value: 'TERMINATED', label: $localize`Left the company` },
];

const EMPLOYEES: ResourceDefinition<Employee> = {
  endpoint: API_PATHS.employees,
  title: $localize`Employees`,
  singular: $localize`employee`,
  searchable: true,
  defaultSort: 'lastName,asc',
  heading: ({ fullName }) => fullName,
  columns: [
    {
      key: 'lastName',
      label: $localize`Full name`,
      value: ({ fullName }) => fullName,
      sortable: true,
    },
    { key: 'phone', label: $localize`Phone` },
    { key: 'hireDate', label: $localize`Hire date`, format: 'date', sortable: true },
    { key: 'employmentStatus', label: $localize`Status`, format: 'status' },
  ],
  filters: [{ key: 'employmentStatus', label: $localize`Status`, type: 'select', options: STATUS_OPTIONS }],
  form: {
    createPermission: PERMISSIONS.userManage,
    validators: [dateOrderValidator('hireDate', 'terminationDate')],
    fields: [
      { key: 'firstName', label: $localize`First name`, type: 'text', required: true },
      { key: 'lastName', label: $localize`Last name`, type: 'text', required: true },
      { key: 'phone', label: $localize`Phone`, type: 'tel' },
      { key: 'email', label: $localize`Email`, type: 'email' },
      { key: 'hireDate', label: $localize`Hire date`, type: 'date', required: true },
      {
        key: 'employmentStatus',
        label: $localize`Employment status`,
        type: 'select',
        required: true,
        options: STATUS_OPTIONS,
        updateOnly: true,
      },
      { key: 'terminationDate', label: $localize`Departure date`, type: 'date', updateOnly: true },
      { key: 'address', label: $localize`Address`, type: 'textarea' },
      { key: 'notes', label: $localize`Notes`, type: 'textarea' },
    ],
  },
  sections: [
    {
      title: $localize`Personal information`,
      rows: [
        { key: 'phone', label: $localize`Phone` },
        { key: 'email', label: $localize`Email` },
        { key: 'address', label: $localize`Address` },
        { key: 'notes', label: $localize`Notes` },
      ],
    },
    {
      title: $localize`Employment information`,
      rows: [
        { key: 'hireDate', label: $localize`Hire date`, format: 'date' },
        { key: 'employmentStatus', label: $localize`Status`, format: 'status' },
        { key: 'terminationDate', label: $localize`Departure date`, format: 'date' },
      ],
    },
  ],
  related: [
    {
      title: $localize`Salary history`,
      permission: PERMISSIONS.payrollManage,
      path: ({ id }) => `${API_PATHS.salaryRecords}/${id}`,
      columns: [
        { key: 'effectiveFrom', label: $localize`Effective from`, format: 'date' },
        { key: 'effectiveUntil', label: $localize`Effective until`, format: 'date' },
        { key: 'baseSalary', label: $localize`Base salary`, format: 'money' },
      ],
    },
  ],
};

export default resourceRoutes(EMPLOYEES);
