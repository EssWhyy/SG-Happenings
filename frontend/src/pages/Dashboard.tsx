import { useState, useEffect, useCallback } from 'react';
import { useAuth } from 'react-oidc-context';
import type { Listing, User } from '../../../shared/apiContract';
import CreateEditListingView from './CreateEditListingView';
import BookmarkDirectoryView from './BookmarkDirectoryView';
import ViewListingDetail from './ViewListingDetail';
import ChatView from './ChatView';
import ChatDirectoryView from './ChatDirectoryView';
import './styles/dashboard.scss';

export type DashboardView = 'create_edit' | 'bookmark' | 'view' | 'chat' | 'chat_directory';

interface DashboardProps {
  view: DashboardView;
  setView?: (view: DashboardView) => void;
  listings: Listing[];
  setListings: React.Dispatch<React.SetStateAction<Listing[]>>;
  onLogout: () => void;
  pendingCoords: { lat: number; lng: number } | null;
  onSuccess?: (newListing: Listing) => void;
  onClose?: () => void;
  selectedListing?: Listing | null;
  onSelectListing?: (listing: Listing) => void;
  onEditListing?: (listing: Listing) => void;
  onChat?: (listing: Listing) => void;
  onOpenLogin?: () => void;
}

export default function Dashboard({
  view,
  setView,
  listings,
  setListings,
  onLogout,
  pendingCoords,
  onSuccess,
  onClose,
  selectedListing,
  onSelectListing,
  onEditListing,
  onChat,
  onOpenLogin
}: DashboardProps) {
  const backendUrl = import.meta.env.VITE_API_URL;
  const auth = useAuth();
  const cognitoUserEmail = auth.user?.profile?.email || 'Unknown User';
  const cognitoUserId = auth.user?.profile?.sub || '';

  const [selectedChatRecipientId, setSelectedChatRecipientId] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<string[]>([]);

  // Fetch the signed-in user's record, creating it first if this account has none yet
  const getOrCreateUser = useCallback(async (): Promise<User> => {
    const res = await fetch(`${backendUrl}/api/users/${cognitoUserId}`);
    if (res.ok) return res.json();
    if (res.status !== 404) throw new Error('Failed to fetch current user');

    const email = String(auth.user?.profile?.email || '');
    const name = String(auth.user?.profile?.name || auth.user?.profile?.preferred_username || email);
    const createRes = await fetch(`${backendUrl}/api/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: cognitoUserId, name, email }),
    });
    if (!createRes.ok) throw new Error('Failed to create user record');
    return (await createRes.json()).user as User;
  }, [backendUrl, cognitoUserId, auth.user]);

  // Load the signed-in user's bookmarked listing ids
  useEffect(() => {
    if (!auth.isAuthenticated || !cognitoUserId) {
      setBookmarks([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const me = await getOrCreateUser();
        if (!cancelled) setBookmarks(me.bookmarks || []);
      } catch (err) {
        console.error('[Dashboard] Bookmark load error:', err);
      }
    })();
    return () => { cancelled = true; };
  }, [cognitoUserId, auth.isAuthenticated, getOrCreateUser]);

  const handleToggleBookmark = useCallback(async (listing: Listing) => {
    if (!auth.isAuthenticated || !cognitoUserId) {
      if (onOpenLogin) onOpenLogin();
      return;
    }
    if (listing.authorId === cognitoUserId) return; // own listings can't be bookmarked

    const previous = bookmarks;
    const next = previous.includes(listing.id)
      ? previous.filter(id => id !== listing.id)
      : [...previous, listing.id];
    setBookmarks(next); // optimistic

    try {
      // PUT overwrites name/email too, so re-read the record and send them back unchanged
      const me = await getOrCreateUser();
      const res = await fetch(`${backendUrl}/api/users/${cognitoUserId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: me.name, email: me.email, bookmarks: next }),
      });
      if (!res.ok) throw new Error('Bookmark update rejected.');
    } catch (err) {
      console.error('[Dashboard] Toggle bookmark error:', err);
      setBookmarks(previous);
      alert('Failed to update bookmark.');
    }
  }, [auth.isAuthenticated, backendUrl, bookmarks, cognitoUserId, getOrCreateUser, onOpenLogin]);


  const handleChat = (listing: Listing) => {
    const isAuthor = listing.authorId === cognitoUserId;

    if (isAuthor) {
      if (setView) {
        setView('chat_directory');
      }
    } else {
      if (onChat) {
        onChat(listing);
      } else if (setView) {
        setSelectedChatRecipientId(listing.authorId);
        setView('chat');
      }
    }
  };

  const handleDeleteListing = async (listing: Listing) => {
    if (listing.authorId !== cognitoUserId) return;
    if (!confirm('Are you sure you want to delete this listing? This cannot be undone.')) return;
    try {
      const response = await fetch(`${backendUrl}/api/listings/${listing.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authorId: cognitoUserId }),
      });
      if (!response.ok) throw new Error('Delete request rejected.');
      // Removing it from shared state also removes its node from the map
      setListings(prev => prev.filter(item => item.id !== listing.id));
      if (onClose) onClose();
    } catch (err) {
      console.error('[Dashboard] Delete listing error:', err);
      alert('Failed to delete listing.');
    }
  };

  const handleSelectChatFromDirectory = (recipientId: string) => {
    setSelectedChatRecipientId(recipientId);
    if (setView) setView('chat');
  };

  return (
    <div className="dashboard-container">
      <div className="dashboard-header-auth">
        <div className="user-info">
          <span className="user-label">Logged in as:</span>
          <div className="user-email">{cognitoUserEmail}</div>
        </div>
        <button onClick={onLogout} className="btn-logout">
          Log Out Session
        </button>
      </div>

      {view === 'create_edit' && (
        <CreateEditListingView
          backendUrl={backendUrl}
          cognitoUserId={cognitoUserId}
          selectedListing={selectedListing}
          pendingCoords={pendingCoords}
          listings={listings}
          setListings={setListings}
          onSuccess={onSuccess}
          onClose={onClose}
          onOpenLogin={onOpenLogin}
        />
      )}

      {view === 'bookmark' && (
        <BookmarkDirectoryView
          backendUrl={backendUrl}
          cognitoUserId={cognitoUserId}
          listings={listings}
          setListings={setListings}
          bookmarks={bookmarks}
          onSelectListing={onSelectListing}
          onEditListing={onEditListing}
          onOpenLogin={onOpenLogin}
        />
      )}

      {view === 'view' && (
        <ViewListingDetail
          selectedListing={selectedListing}
          cognitoUserId={cognitoUserId}
          onEditListing={onEditListing}
          onClose={onClose}
          onChat={handleChat}
          onDelete={handleDeleteListing}
          isBookmarked={!!selectedListing && bookmarks.includes(selectedListing.id)}
          onBookmark={handleToggleBookmark}
        />
      )}

      {view === 'chat_directory' && selectedListing && (
        <ChatDirectoryView
          listing={selectedListing}
          currentUserId={cognitoUserId}
          onBack={() => {
            if (setView) setView('view');
          }}
          onSelectChat={handleSelectChatFromDirectory}
        />
      )}

      {view === 'chat' && selectedListing && (
        <ChatView
          listing={selectedListing}
          currentUserId={cognitoUserId}
          currentUserEmail={cognitoUserEmail}
          recipientId={selectedChatRecipientId || selectedListing.authorId}
          onBack={() => {
            if (setView) {
              const isAuthor = selectedListing.authorId === cognitoUserId;
              setView(isAuthor ? 'chat_directory' : 'view');
            }
          }}
        />
      )}
    </div>
  );
}