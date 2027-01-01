// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { ProductGallery } from './ProductGallery';

const images = [
  'https://cdn.example.com/gallery-1.jpg',
  'https://cdn.example.com/gallery-2.jpg',
  'https://cdn.example.com/gallery-3.jpg',
];
const name = 'Test Product';

afterEach(cleanup);

describe('ProductGallery', () => {
  it('selects the first image initially and marks its thumbnail as pressed', () => {
    render(<ProductGallery images={images} name={name} />);

    const mainImage = screen.getByAltText(`${name} — view 1 of 3`);
    expect(mainImage.getAttribute('src')).toBe(images[0]);

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(3);
    expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
    ]);
  });

  it('shows the clicked thumbnail as the main image and marks only that thumbnail', async () => {
    const user = userEvent.setup();
    render(<ProductGallery images={images} name={name} />);

    await user.click(screen.getByRole('button', { name: `View image 2 of 3: ${name}` }));

    expect(screen.getByAltText(`${name} — view 2 of 3`).getAttribute('src')).toBe(images[1]);
    expect(
      screen
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-pressed'))
    ).toEqual(['false', 'true', 'false']);

    await user.click(screen.getByRole('button', { name: `View image 3 of 3: ${name}` }));

    expect(screen.getByAltText(`${name} — view 3 of 3`).getAttribute('src')).toBe(images[2]);
    expect(
      screen
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-pressed'))
    ).toEqual(['false', 'false', 'true']);
  });

  it('uses native button semantics with accessible labels for every thumbnail', () => {
    render(<ProductGallery images={images} name={name} />);

    for (const [idx, image] of images.entries()) {
      const button = screen.getByRole('button', {
        name: `View image ${idx + 1} of ${images.length}: ${name}`,
      });
      expect(button.tagName).toBe('BUTTON');
      expect(button.getAttribute('type')).toBe('button');
      expect(button.querySelector('img')?.getAttribute('src')).toBe(image);
    }
  });

  it('changes the main image with Enter and Space from the keyboard', async () => {
    const user = userEvent.setup();
    render(<ProductGallery images={images} name={name} />);

    const view2 = screen.getByRole('button', { name: `View image 2 of 3: ${name}` });
    view2.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByAltText(`${name} — view 2 of 3`).getAttribute('src')).toBe(images[1]);
    expect(view2.getAttribute('aria-pressed')).toBe('true');

    const view3 = screen.getByRole('button', { name: `View image 3 of 3: ${name}` });
    view3.focus();
    await user.keyboard(' ');
    expect(screen.getByAltText(`${name} — view 3 of 3`).getAttribute('src')).toBe(images[2]);
    expect(view3.getAttribute('aria-pressed')).toBe('true');
  });

  it('renders only the main image for a single-image product', () => {
    render(<ProductGallery images={[images[0]]} name={name} />);

    expect(screen.getByAltText(name).getAttribute('src')).toBe(images[0]);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
