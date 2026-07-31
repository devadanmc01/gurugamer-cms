import type { CollectionConfig } from 'payload'

export const Translations: CollectionConfig = {
  slug: 'translations',
  admin: {
    useAsTitle: 'key',
    defaultColumns: ['key', 'langpair', 'source', 'fetchedAt', 'hits'],
  },
  access: {
    read: () => true,
  },
  fields: [
    {
      name: 'key',
      type: 'text',
      required: true,
      index: true,
      admin: { description: 'sha1(text + ":" + langpair)' },
    },
    {
      name: 'langpair',
      type: 'text',
      required: true,
      defaultValue: 'en|es',
    },
    {
      name: 'original',
      type: 'textarea',
      required: true,
    },
    {
      name: 'translated',
      type: 'textarea',
      required: true,
    },
    {
      name: 'source',
      type: 'text',
      defaultValue: 'mymemory',
    },
    {
      name: 'fetchedAt',
      type: 'date',
      required: true,
    },
    {
      name: 'hits',
      type: 'number',
      defaultValue: 0,
    },
  ],
  indexes: [
    {
      fields: ['key', 'langpair'],
      unique: true,
    },
  ],
}
