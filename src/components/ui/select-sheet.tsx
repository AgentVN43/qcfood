import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { SearchInput } from '@/components/ui/search-input';
import type { SelectOption } from '@/components/ui/select-field';
import { normalize } from '@/lib/placeSearch';
import { cn } from '@/lib/utils';

export interface SelectSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  options: readonly SelectOption[];
  value: string;
  onPick: (id: string) => void;
}

/** The searchable half of `SelectField`; use that, not this. */
export function SelectSheet({ open, onOpenChange, title, options, value, onPick }: SelectSheetProps) {
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const needle = normalize(query);
  const shown = options.filter((o) => normalize(o.label).includes(needle));

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        <div className="px-4 pb-2">
          <SearchInput label={`Tìm ${title.toLowerCase()}`} value={query} onChange={setQuery} />
        </div>
        {/* A fixed height, so the sheet does not jump while someone types. */}
        <ul className="h-[55vh] overflow-y-auto px-2 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {shown.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                aria-pressed={o.id === value}
                onClick={() => onPick(o.id)}
                className={cn(
                  'flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
                  o.id === value && 'bg-primary-soft font-semibold text-primary'
                )}
              >
                <span className="min-w-0 flex-1 break-words">{o.label}</span>
                {o.hint && (
                  <span className="tabular shrink-0 text-xs font-normal text-muted-foreground">
                    {o.hint}
                  </span>
                )}
                {o.id === value && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
              </button>
            </li>
          ))}
          {shown.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-muted-foreground">
              Không thấy «{query.trim()}».
            </li>
          )}
        </ul>
      </DrawerContent>
    </Drawer>
  );
}
