import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { evaluatePatternDocument, selectInLassoDoc } from '../ui/coreAdapter';
import { createSkirtPracticeDocument } from '../ui/fixtures/skirtFixture';
import { LassoOverlay } from './LassoOverlay';

describe('Task 28: LassoOverlay yellow circle and numbered candidates', () => {
  it('renders_yellowLassoPath_andNumberedClickableCandidateBadges', () => {
    const doc = createSkirtPracticeDocument();
    const evaluated = evaluatePatternDocument(doc);
    // Circle enclosing f-waist-side (260,0) and f-hip-side (260,180)
    const lassoPath = [
      { x: 240, y: -10 },
      { x: 280, y: -10 },
      { x: 280, y: 200 },
      { x: 240, y: 200 },
    ];
    const selection = selectInLassoDoc(doc, evaluated, lassoPath);
    expect(selection.targets.length).toBeGreaterThanOrEqual(2);

    const onPickCandidate = vi.fn();
    const { container } = render(
      <svg>
        <LassoOverlay
          document={doc}
          evaluated={evaluated}
          activePath={lassoPath}
          drawing={false}
          selection={selection}
          radiusMm={4}
          onPickCandidate={onPickCandidate}
        />
      </svg>,
    );

    const yellowPath = container.querySelector('[data-testid="lasso-path"]');
    expect(yellowPath).toBeTruthy();
    expect(yellowPath?.getAttribute('d')).toContain('Z');

    expect(screen.getByText('①')).toBeTruthy();
    expect(screen.getByText('②')).toBeTruthy();

    const firstBadge = screen.getByRole('button', { name: /^후보 1:/ });
    fireEvent.click(firstBadge);
    expect(onPickCandidate).toHaveBeenCalledWith(selection.targets[0]);
  });
});
