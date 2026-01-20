import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProfilePage from '@/app/account/profile/page';

describe('ProfilePage', () => {
  it('renders personal space header', () => {
    render(<ProfilePage />);
    expect(screen.getByText('个人空间')).toBeTruthy();
  });
});