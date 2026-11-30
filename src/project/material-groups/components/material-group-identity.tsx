import { Folder } from 'lucide-react';

export function MaterialGroupIdentity({ name }: { name: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Folder className="size-4 shrink-0 text-muted-foreground" />
      <span className="whitespace-normal break-words" title={name}>
        {name}
      </span>
    </span>
  );
}
