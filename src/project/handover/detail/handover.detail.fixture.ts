import type { DetailSpec } from '@/builders/detail';

const spec = {
  componentName: 'HandoverDetailLayout',
  tabs: [
    { value: 'items', label: 'Danh sách thiết bị', icon: 'Boxes' },
    { value: 'history', label: 'Diễn biến', icon: 'History' },
  ],
} satisfies DetailSpec;

export default spec;
