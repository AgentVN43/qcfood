import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

/** A box that filters the list under it as you type. */
export function SearchInput({
  value,
  onChange,
  label,
  placeholder = `${label}…`,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
}) {
  return (
    <div className="relative">
      <Search
        className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        className="pl-9"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        // Inside a form, Enter here must not save the form.
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
      />
    </div>
  );
}
