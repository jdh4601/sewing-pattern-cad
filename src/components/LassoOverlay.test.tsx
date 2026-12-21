import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { evaluatePatternDocument, selectInLassoDoc } from '../ui/coreAdapter';
import { createSkirtPracticeDocument } from '../ui/fixtures/skirtFixture';
import { LassoOverlay } from './LassoOverlay';

describe('Task 28: LassoOverlay smooth yellow circle, glow highlights, and on-demand numbers', () => {
  const doc = createSkirtPracticeDocument();
  const evaluated = evaluatePatternDocument(doc);
  const lassoPath = [
    { x: 240, y: -10 },
    { x: 280, y: -10 },
    { x: 280, y: 200 },
    { x: 240, y: 200 },
  ];
  const selection = selectInLassoDoc(doc, evaluated, lassoPath);

  it('renders_smoothYellowPath_andSubtleGlowWithoutNumbersByDefault', () => {
    const { container } = render(
      <svg>
        <LassoOverlay
          document={doc}
          evaluated={evaluated}
          activePath={lassoPath}
          drawing={false}
          selection={selection}
          radiusMm={4}
        />
      </svg>,
    );

    const yellowPath = container.querySelector('[data-testid="lasso-path"]');
    expect(yellowPath).toBeTruthy();
    expect(yellowPath?.getAttribute('d')).toContain('Q ');
    expect(yellowPath?.getAttribute('d')).toContain('Z');

    expect(container.querySelectorAll('.cad-lasso-candidate').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('①')).toBeNull();
    expect(screen.queryByText('②')).toBeNull();
  });

  it('shows_clickableNumberedBadges_whenShowNumbersIsEnabled', () => {
    const onPickCandidate = vi.fn();
    render(
      <svg>
        <LassoOverlay
          document={doc}
          evaluated={evaluated}
          activePath={lassoPath}
          drawing={false}
          selection={selection}
          showNumbers={true}
          radiusMm={4}
          onPickCandidate={onPickCandidate}
        />
      </svg>,
    );

    expect(screen.getByText('①')).toBeTruthy();
    expect(screen.getByText('②')).toBeTruthy();

    const firstBadge = screen.getByRole('button', { name: /^후보 1:/ });
    fireEvent.click(firstBadge);
    expect(onPickCandidate).toHaveBeenCalledWith(selection.targets[0]);
  });
});
