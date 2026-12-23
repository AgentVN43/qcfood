import * as React from 'react';
import { X } from 'lucide-react';
import { Drawer as DrawerPrimitive } from 'vaul';
import { cn } from '@/lib/utils';

const InsideDrawer = React.createContext(false);
const BusyDrawer = React.createContext(false);

const Drawer = ({
  shouldScaleBackground = true,
  busy = false,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Root> & {
  /** While something is being sent: no swipe, tap outside or ✕ may close the
   *  sheet, or a failure would be reported to nobody. */
  busy?: boolean;
}) => {
  // A sheet opened from inside another has to tell the one below, or dragging
  // and closing act on both.
  const nested = React.useContext(InsideDrawer);
  return (
    <BusyDrawer.Provider value={busy}>
      {nested ? (
        <DrawerPrimitive.NestedRoot dismissible={!busy} {...props} />
      ) : (
        <DrawerPrimitive.Root
          shouldScaleBackground={shouldScaleBackground}
          dismissible={!busy}
          {...props}
        />
      )}
    </BusyDrawer.Provider>
  );
};
Drawer.displayName = 'Drawer';

const DrawerTrigger = DrawerPrimitive.Trigger;
const DrawerClose = DrawerPrimitive.Close;
const DrawerPortal = DrawerPrimitive.Portal;

const DrawerOverlay = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DrawerPrimitive.Overlay
    ref={ref}
    className={cn('fixed inset-0 z-50 bg-black/50', className)}
    {...props}
  />
));
DrawerOverlay.displayName = DrawerPrimitive.Overlay.displayName;

const DrawerContent = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <DrawerPortal>
    <DrawerOverlay />
    <DrawerPrimitive.Content
      ref={ref}
      className={cn(
        'fixed inset-x-0 bottom-0 z-50 mx-auto flex h-auto max-h-[92vh] max-w-lg flex-col rounded-t-3xl border border-border/70 bg-surface',
        className
      )}
      {...props}
    >
      <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-muted" />
      <InsideDrawer.Provider value>{children}</InsideDrawer.Provider>
    </DrawerPrimitive.Content>
  </DrawerPortal>
));
DrawerContent.displayName = 'DrawerContent';

/** Title (and a line of explanation) on the left, the way out on the right. */
const DrawerHeader = ({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn('flex shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-3', className)}
    {...props}
  >
    <div className="grid min-w-0 flex-1 gap-1 pt-1.5 text-left">{children}</div>
    <DrawerPrimitive.Close
      aria-label="Đóng"
      disabled={React.useContext(BusyDrawer)}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-muted-foreground disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <X className="h-5 w-5" aria-hidden="true" />
    </DrawerPrimitive.Close>
  </div>
);
DrawerHeader.displayName = 'DrawerHeader';

const DrawerFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      'mt-auto flex shrink-0 flex-col gap-2 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3',
      className
    )}
    {...props}
  />
);
DrawerFooter.displayName = 'DrawerFooter';

const DrawerTitle = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DrawerPrimitive.Title
    ref={ref}
    className={cn('text-lg font-semibold', className)}
    {...props}
  />
));
DrawerTitle.displayName = DrawerPrimitive.Title.displayName;

const DrawerDescription = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DrawerPrimitive.Description
    ref={ref}
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
));
DrawerDescription.displayName = DrawerPrimitive.Description.displayName;

export {
  Drawer,
  DrawerPortal,
  DrawerOverlay,
  DrawerTrigger,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerFooter,
  DrawerTitle,
  DrawerDescription,
};
