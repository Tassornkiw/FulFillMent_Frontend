import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import DayFirstDateTimeInput from './DayFirstDateTimeInput';

function Input() {
  const [value, setValue] = useState('');
  return <><DayFirstDateTimeInput label="From" value={value} onChange={setValue} /><output>{value}</output></>;
}

describe('DayFirstDateTimeInput', () => {
  it('keeps invalid typed dates visible and prevents passing a rolled-over date to the picker', () => {
    render(<Input />);
    const input = screen.getByRole('textbox', { name: 'From' });
    fireEvent.change(input, { target: { value: '31/04/2026 10:00' } });
    expect(input).toHaveValue('31/04/2026 10:00');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('From ปฏิทิน')).toHaveValue('');
  });

  it('synchronizes valid typed text and picker values without converting to UTC', () => {
    render(<Input />);
    const input = screen.getByRole('textbox', { name: 'From' });
    const picker = screen.getByLabelText('From ปฏิทิน');
    fireEvent.change(input, { target: { value: '07/10/2026 09:05' } });
    expect(picker).toHaveValue('2026-10-07T09:05');
    expect(screen.getByRole('status')).toHaveTextContent('2026-10-07T09:05');
    fireEvent.change(picker, { target: { value: '2026-10-08T11:30' } });
    expect(input).toHaveValue('08/10/2026 11:30');
    expect(input).toHaveAttribute('aria-invalid', 'false');
  });
});
