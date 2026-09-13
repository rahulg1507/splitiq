import { render, screen, waitFor } from '@testing-library/react';
import App from './App';

test('renders the SplitIQ landing page', async () => {
  render(<App />);
  await waitFor(() => {
    const heading = screen.getByRole('heading', { name: /split expenses\. zero awkwardness\./i });
    expect(heading).toBeInTheDocument();
  });
});
