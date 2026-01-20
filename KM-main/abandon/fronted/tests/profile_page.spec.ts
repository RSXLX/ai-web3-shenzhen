import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import ProfilePage from '@/app/account/profile/page';

describe('ProfilePage (basic render)', () => {
  it('renders title', () => {
    render(React.createElement(ProfilePage));
    expect(screen.getByText('个人空间')).toBeTruthy();
  });
});