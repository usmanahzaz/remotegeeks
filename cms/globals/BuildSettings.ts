import type { GlobalConfig } from 'payload';
import { isStaffUser, staff } from '../access';
import { audit, actorFrom } from '../audit';

/**
 * RemoteGeeks Build: the business-wide limits on AI spending. Each plan's own monthly ceiling is on the plan
 * (Plans → Build → hidden AI cost ceiling); these settings sit above all customers.
 */
export const BuildSettings: GlobalConfig = {
  slug: 'build-settings',
  label: 'Build settings',
  admin: { group: 'Build', description: 'Limits on what RemoteGeeks Build spends on AI, and a switch to pause building.' },
  access: { read: ({ req }) => isStaffUser(req.user), update: staff('admin') },
  hooks: {
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        if (doc.pause !== previousDoc?.pause || doc.dailyBudgetUsd !== previousDoc?.dailyBudgetUsd || doc.noPlanCapUsd !== previousDoc?.noPlanCapUsd) {
          await audit(req.payload, { action: 'build.settings_changed', entity: 'build-settings', meta: { pause: doc.pause, dailyBudgetUsd: doc.dailyBudgetUsd, noPlanCapUsd: doc.noPlanCapUsd, before: { pause: previousDoc?.pause, dailyBudgetUsd: previousDoc?.dailyBudgetUsd, noPlanCapUsd: previousDoc?.noPlanCapUsd } }, ...actorFrom(req) });
        }
        return doc;
      },
    ],
  },
  fields: [
    {
      name: 'pause', type: 'select', defaultValue: 'none', required: true, label: 'Building',
      options: [
        { label: 'On for everyone', value: 'none' },
        { label: 'Paused for Basic (and accounts without a plan)', value: 'basic' },
        { label: 'Paused for everyone', value: 'all' },
      ],
      admin: { description: 'The kill switch. Customers who try to build while paused are told to try again shortly. Going live and undo keep working.' },
    },
    {
      type: 'row',
      fields: [
        { name: 'dailyBudgetUsd', type: 'number', defaultValue: 50, min: 0, required: true, label: 'Daily AI budget (US$)', admin: { description: 'Staff are emailed at 50%, 80% and 100%. At 100% Basic building pauses for the rest of the day (UTC); at twice the budget all building pauses. 0 = no daily budget.' } },
        { name: 'noPlanCapUsd', type: 'number', defaultValue: 3, min: 0, required: true, label: 'Monthly AI ceiling without a plan (US$)', admin: { description: 'For accounts building with test messages (staging and local). 0 = no ceiling.' } },
      ],
    },
    { name: 'alertDay', type: 'text', admin: { readOnly: true, description: 'Last day (UTC) a budget email was sent' } },
    { name: 'alertLevel', type: 'number', admin: { readOnly: true, description: 'Highest budget email sent that day (50, 80 or 100)' } },
  ],
};
