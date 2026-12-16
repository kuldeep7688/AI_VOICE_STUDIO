import { render, screen } from '@testing-library/react';
import App from '../../src/App';

describe('App', () => {
  it('renders the brand name', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'AI Voice Studio' })).toBeInTheDocument();
  });

  it('renders the Pro Audio Engine subtext', () => {
    render(<App />);
    expect(screen.getByText('Pro Audio Engine')).toBeInTheDocument();
  });

  it('renders all four navigation items', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: 'Home' })).toBeInTheDocument();
    for (const name of ['Studio', 'Cloning', 'Library']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('has no non-functional placeholder controls', () => {
    render(<App />);
    expect(screen.queryByText('New Project')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Search...')).not.toBeInTheDocument();
    expect(screen.queryByText('Support')).not.toBeInTheDocument();
  });

  it('renders sidebar footer items', async () => {
    render(<App />);
    expect(await screen.findByText(/Backend (online|offline)|Checking/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Help/ })).toHaveAttribute('href', expect.stringContaining('github.com'));
    expect(screen.getByText('Light Mode')).toBeInTheDocument();
  });

  it('links API Docs to the backend docs', () => {
    render(<App />);
    expect(screen.getByRole('link', { name: 'API Docs' })).toHaveAttribute('href', 'http://localhost:8000/docs');
  });

  it('renders the TopAppBar with screen title', () => {
    render(<App />);
    expect(screen.getByText('Overview')).toBeInTheDocument();
  });
});
