// frontend/src/components/Header.tsx
import React, { useState, useEffect } from 'react';
import type { Listing } from '../../../shared/apiContract';

interface HeaderProps {
  userAvatarUrl?: string | null;
  onBookmarkClick?: () => void;
  onProfileClick?: () => void;
  /** Called with the debounced query (empty string when cleared). */
  onSearch?: (query: string) => void;
  /** Matching listings for the current debounced query; null when no search is active. */
  searchResults?: Listing[] | null;
  onSelectSearchResult?: (listing: Listing) => void;
}

const SEARCH_DEBOUNCE_MS = 1000;
const MAX_DROPDOWN_ITEMS = 20;
const EXCERPT_LENGTH = 160;

const makeExcerpt = (text?: string) => {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim();
  return clean.length > EXCERPT_LENGTH ? `${clean.slice(0, EXCERPT_LENGTH).trimEnd()}…` : clean;
};

const SearchResultItem: React.FC<{ listing: Listing; onSelect: () => void }> = React.memo(
  ({ listing, onSelect }) => {
    const [imgError, setImgError] = useState(false);
    const showImage = Boolean(listing.image) && !imgError;
    const excerpt = makeExcerpt(listing.description);
    const date = new Date(listing.expiryDate).toLocaleDateString();

    return (
      <li style={dropdownItemStyle} onClick={onSelect}>
        {showImage ? (
          <img
            src={listing.image}
            alt=""
            loading="lazy"
            onError={() => setImgError(true)}
            style={thumbStyle}
          />
        ) : (
          <div style={{ ...thumbStyle, background: '#eee', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem' }}>
            {listing.emoji || '📍'}
          </div>
        )}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {listing.emoji ? `${listing.emoji} ` : ''}{listing.title}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#888', margin: '2px 0' }}>
            {listing.district} · Date: {date}
          </div>
          {excerpt && <div style={{ fontSize: '0.8rem', color: '#555', lineHeight: 1.3 }}>{excerpt}</div>}
        </div>
      </li>
    );
  }
);

export const Header: React.FC<HeaderProps> = ({ 
  userAvatarUrl, 
  onBookmarkClick, 
  onProfileClick,
  onSearch,
  searchResults,
  onSelectSearchResult,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // Debounce: push the query upward only after the user stops typing for 1s.
  useEffect(() => {
    const trimmed = searchQuery.trim();
    const timer = setTimeout(() => {
      onSearch?.(trimmed);
      setIsDropdownOpen(trimmed !== '');
    }, trimmed === '' ? 0 : SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  return (
    <header style={{
      width: '100%',
      height: '50px',
      backgroundColor: '#ffffff',
      boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 16px',
      boxSizing: 'border-box',
      position: 'relative',
      zIndex: 1000,
      fontFamily: 'system-ui, -apple-system, sans-serif',
      gap: '12px'
    }}>
      {/* Left Action: Bookmark */}
      <button 
        onClick={onBookmarkClick}
        style={iconButtonStyle}
        aria-label="Bookmarks"
      >
        🔖
      </button>

      {/* Center Title & Search Bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
        <h1 style={{
          margin: 0,
          fontSize: '1rem',
          fontWeight: 600,
          color: '#333',
          whiteSpace: 'nowrap'
        }}>
          SG Happenings
        </h1>

        <div style={{ flex: 1, position: 'relative' }}>
        <input
          type="text"
          placeholder="Search listings by title or description..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onFocus={() => searchQuery.trim() && setIsDropdownOpen(true)}
          onKeyDown={(e) => e.key === 'Escape' && setIsDropdownOpen(false)}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: '6px 12px',
            borderRadius: '16px',
            border: '1px solid #ccc',
            fontSize: '0.875rem',
            outline: 'none'
          }}
        />

          {isDropdownOpen && searchResults && (
            <>
              <div
                onClick={() => setIsDropdownOpen(false)}
                style={{ position: 'fixed', inset: 0, zIndex: 1 }}
              />
              <ul style={dropdownStyle}>
                {searchResults.length === 0 ? (
                  <li style={{ ...dropdownItemStyle, color: '#888', cursor: 'default' }}>No matching listings</li>
                ) : (
                  searchResults.slice(0, MAX_DROPDOWN_ITEMS).map((l) => (
                    <SearchResultItem
                      key={l.id}
                      listing={l}
                      onSelect={() => {
                        setIsDropdownOpen(false);
                        onSelectSearchResult?.(l);
                      }}
                    />
                  ))
                )}
                {searchResults.length > MAX_DROPDOWN_ITEMS && (
                  <li style={{ ...dropdownItemStyle, color: '#888', cursor: 'default' }}>
                    +{searchResults.length - MAX_DROPDOWN_ITEMS} more shown on the map
                  </li>
                )}
              </ul>
            </>
          )}
        </div>
      </div>

      {/* Right Action: Profile / Login */}
      <button 
        onClick={onProfileClick}
        style={iconButtonStyle}
        aria-label="User Profile"
      >
        {userAvatarUrl ? (
          <img 
            src={userAvatarUrl} 
            alt="User Profile" 
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              objectFit: 'cover'
            }} 
          />
        ) : (
          '👤'
        )}
      </button>
    </header>
  );
};

const dropdownStyle: React.CSSProperties = {
  position: 'absolute',
  top: 'calc(100% + 6px)',
  left: 0,
  right: 0,
  margin: 0,
  padding: '4px 0',
  listStyle: 'none',
  background: '#fff',
  border: '1px solid #e5e7eb',
  borderRadius: '8px',
  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
  maxHeight: '320px',
  overflowY: 'auto',
  zIndex: 2,
};

const thumbStyle: React.CSSProperties = {
  width: '56px',
  height: '56px',
  flexShrink: 0,
  borderRadius: '6px',
  objectFit: 'cover',
};

const dropdownItemStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '10px',
  padding: '8px 12px',
  fontSize: '0.875rem',
  color: '#333',
  cursor: 'pointer',
};

const iconButtonStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  fontSize: '1.4rem',
  cursor: 'pointer',
  padding: '8px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

export default Header;