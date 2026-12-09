import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Card, CardContent, CardFooter, CardHeader } from './card';

describe('CardHeader', () => {
  it('uses the shared compact vertical padding by default', () => {
    render(
      <Card>
        <CardHeader data-testid="card-header" />
      </Card>,
    );

    expect(screen.getByTestId('card-header')).toHaveClass(
      'px-[var(--admin-card-padding)]',
    );
    expect(screen.getByTestId('card-header')).toHaveClass(
      'py-[var(--admin-card-header-padding-y)]',
      'min-h-[var(--admin-card-header-min-height)]',
    );
  });

  it('does not render section borders by default', () => {
    render(
      <Card>
        <CardHeader data-testid="card-header" />
        <CardFooter data-testid="card-footer" />
      </Card>,
    );

    expect(screen.getByTestId('card-header')).not.toHaveClass('border-b');
    expect(screen.getByTestId('card-header')).toHaveAttribute(
      'data-section-borders',
      'none',
    );
    expect(screen.getByTestId('card-footer')).not.toHaveClass('border-t');
  });

  it('renders section borders when enabled', () => {
    render(
      <Card sectionBorders="default">
        <CardHeader data-testid="card-header" />
        <CardFooter data-testid="card-footer" />
      </Card>,
    );

    expect(screen.getByTestId('card-header')).toHaveClass('border-b');
    expect(screen.getByTestId('card-header')).toHaveAttribute(
      'data-section-borders',
      'default',
    );
    expect(screen.getByTestId('card-footer')).toHaveClass('border-t');
  });

  it('uses the compact content padding default and preserves caller spacing overrides', () => {
    const { rerender } = render(
      <Card>
        <CardContent data-testid="card-content" />
      </Card>,
    );

    expect(screen.getByTestId('card-content')).toHaveClass(
      'p-[var(--admin-card-padding)]',
      'pt-[var(--admin-card-content-padding-top,var(--admin-card-padding))]',
    );

    rerender(
      <Card>
        <CardContent className="p-0" data-testid="card-content" />
      </Card>,
    );
    expect(screen.getByTestId('card-content')).toHaveClass('p-0');
    expect(screen.getByTestId('card-content')).not.toHaveClass(
      'p-[var(--admin-card-padding)]',
    );
    expect(screen.getByTestId('card-content')).not.toHaveClass(
      'pt-[var(--admin-card-content-padding-top,var(--admin-card-padding))]',
    );

    rerender(
      <Card>
        <CardContent className="p-5" data-testid="card-content" />
      </Card>,
    );
    expect(screen.getByTestId('card-content')).toHaveClass('p-5');
    expect(screen.getByTestId('card-content')).not.toHaveClass(
      'p-[var(--admin-card-padding)]',
    );
    expect(screen.getByTestId('card-content')).not.toHaveClass(
      'pt-[var(--admin-card-content-padding-top,var(--admin-card-padding))]',
    );

    rerender(
      <Card>
        <CardContent className="pt-0" data-testid="card-content" />
      </Card>,
    );
    expect(screen.getByTestId('card-content')).toHaveClass('pt-0');
    expect(screen.getByTestId('card-content')).not.toHaveClass(
      'pt-[var(--admin-card-content-padding-top,var(--admin-card-padding))]',
    );
  });
});
