import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { SelectField } from './select-field';

const many = ['Đà Lạt', 'Đà Nẵng', 'Huế', 'Hội An', 'Hà Nội', 'Sa Pa', 'Cần Thơ', 'Phú Quốc', 'Vũng Tàu'].map(
  (label) => ({ id: label, label })
);

describe('SelectField', () => {
  it('uses the plain picker while the list is short', () => {
    render(<SelectField title="Điểm đến" options={many.slice(0, 3)} value="Huế" onChange={vi.fn()} />);
    expect(screen.getByLabelText('Điểm đến')).toHaveValue('Huế');
  });

  it('searches a long list without accents, even from inside another sheet', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Drawer open>
        <DrawerContent>
          <DrawerTitle>Tạo chuyến</DrawerTitle>
          <SelectField title="Điểm đến" options={many} value="" emptyLabel="Chưa chọn" onChange={onChange} />
        </DrawerContent>
      </Drawer>
    );

    await user.click(screen.getByRole('combobox', { name: 'Điểm đến' }));
    await user.type(await screen.findByLabelText('Tìm điểm đến'), 'da na');
    expect(screen.queryByRole('button', { name: 'Đà Lạt' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đà Nẵng' }));
    expect(onChange).toHaveBeenCalledWith('Đà Nẵng');
  });
});
