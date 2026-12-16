import { render, screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import { Knob } from '../../src/components/ui/Knob';

function Harness({ initial = 50 }: { initial?: number }) {
  const [v, setV] = useState(initial);
  return <Knob value={v} onChange={setV} defaultValue={50} label="Gain" display={`${v}`} />;
}

describe('Knob', () => {
  it('is exposed as a slider with its value', () => {
    render(<Harness />);
    const knob = screen.getByRole('slider', { name: 'Gain' });
    expect(knob).toHaveAttribute('aria-valuenow', '50');
  });

  it('responds to arrow keys, Home/End and clamps 0–100', () => {
    render(<Harness initial={98} />);
    const knob = screen.getByRole('slider', { name: 'Gain' });
    fireEvent.keyDown(knob, { key: 'ArrowUp' });
    fireEvent.keyDown(knob, { key: 'ArrowUp' });
    expect(knob).toHaveAttribute('aria-valuenow', '100');
    fireEvent.keyDown(knob, { key: 'ArrowDown', shiftKey: true });
    expect(knob).toHaveAttribute('aria-valuenow', '90');
    fireEvent.keyDown(knob, { key: 'Home' });
    expect(knob).toHaveAttribute('aria-valuenow', '0');
  });

  it('responds to the scroll wheel and double-click reset', () => {
    render(<Harness initial={20} />);
    const knob = screen.getByRole('slider', { name: 'Gain' });
    fireEvent.wheel(knob, { deltaY: -100 });
    expect(knob).toHaveAttribute('aria-valuenow', '22');
    fireEvent.doubleClick(knob);
    expect(knob).toHaveAttribute('aria-valuenow', '50');
  });

  it('is inert without onChange', () => {
    render(<Knob value={40} label="Comp" display="x" />);
    const knob = screen.getByRole('slider', { name: 'Comp' });
    fireEvent.keyDown(knob, { key: 'ArrowUp' });
    expect(knob).toHaveAttribute('aria-valuenow', '40');
  });
});
