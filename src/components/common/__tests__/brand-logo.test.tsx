import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AlmanaSymbol, BrandLogo } from '../brand-logo';

describe('BrandLogo — Almana Vector Identity', () => {
  it('renders the primary horizontal bilingual Almana logo by default', () => {
    render(<BrandLogo theme="light" subtitle="Hospital Pharmacy" />);

    const svg = screen.getByRole('img', { name: 'Almana — المانع' });
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('viewBox', '0 0 1120 476');
    expect(screen.getByText('Hospital Pharmacy')).toBeInTheDocument();
  });

  it('renders Arabic-only, English-only, and collapsed symbol-only variants', () => {
    const { rerender } = render(<BrandLogo variant="arabic" />);
    expect(screen.getByRole('img', { name: 'المانع' })).toHaveAttribute(
      'viewBox',
      '0 0 960 340'
    );

    rerender(<BrandLogo variant="english" />);
    expect(screen.getByRole('img', { name: 'almana' })).toHaveAttribute(
      'viewBox',
      '0 0 880 260'
    );

    rerender(<BrandLogo collapsed />);
    expect(screen.getByLabelText('Almana')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Almana — المانع' })).toBeNull();
  });

  it('supports white monochrome and dark-surface variants without losing floral geometry', () => {
    const { container } = render(<BrandLogo theme="white" />);
    const strokes = Array.from(container.querySelectorAll('[stroke]')).map((el) =>
      el.getAttribute('stroke')
    );
    expect(strokes.length).toBeGreaterThan(0);
    expect(strokes.every((color) => color === '#FFFFFF')).toBe(true);

    const { container: symbolContainer } = render(<AlmanaSymbol />);
    const paths = symbolContainer.querySelectorAll('path');
    expect(paths).toHaveLength(2);
  });
});
