import { useEffect, useState, useRef, useMemo, createContext, useContext, useCallback } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from 'react-oidc-context';
import type { AuthProviderProps } from 'react-oidc-context';
import { WebStorageStateStore } from 'oidc-client-ts';
import LoginModal from './components/LoginModal';
import Dashboard from './pages/Dashboard';
import type { DashboardView } from './pages/Dashboard';
import OneMapSingapore from './pages/Map';
import Header from './components/Header';
import type { Listing } from '../../shared/apiContract';
import { getUserAvatarUrl } from './utils/getAvatarUrl';

const cognitoAuthConfig: AuthProviderProps = {
  authority: import.meta.env.VITE_COGNITO_AUTHORITY || 'https://cognito-idp.ap-southeast-1.amazonaws.com/ap-southeast-1_8JmiWWMJZ',
  client_id: import.meta.env.VITE_COGNITO_CLIENT_ID || '5lqa9a9o0nd3eb66uulika4ahs',
  redirect_uri: typeof window !== 'undefined' ? window.location.origin : '',
  response_type: 'code',
  scope: 'email openid profile',
  userStore: typeof window !== 'undefined' 
    ? new WebStorageStateStore({ store: window.localStorage }) 
    : undefined,
  automaticSilentRenew: true,
  onSigninCallback: () => {
    window.history.replaceState({}, document.title, window.location.pathname);
  },
};

interface Coordinates {
  lat: number;
  lng: number;
}

const LISTINGS_CACHE_KEY = 'sgh:listingsCache:v1';
const LAST_SYNCED_KEY = 'sgh:lastSyncedAt:v1';

const isActiveListing = (l: Listing): boolean => !(Date.parse(l.expiryDate) <= Date.now());

function readListingCache(): { listings: Listing[]; lastSyncedAt: string } | null {
  try {
    const rawListings = localStorage.getItem(LISTINGS_CACHE_KEY);
    const lastSyncedAt = localStorage.getItem(LAST_SYNCED_KEY);
    if (!rawListings || !lastSyncedAt || isNaN(new Date(lastSyncedAt).getTime())) return null;
    const parsed = JSON.parse(rawListings);
    if (!Array.isArray(parsed)) return null;
    return { listings: parsed as Listing[], lastSyncedAt };
  } catch {
    return null;
  }
}

function writeListingCache(listings: Listing[]): void {
  try {
    localStorage.setItem(LISTINGS_CACHE_KEY, JSON.stringify(listings));
  } catch (err) {
    console.warn('[App] Could not write listings cache:', err);
  }
}

function writeLastSyncedAt(iso: string): void {
  try {
    localStorage.setItem(LAST_SYNCED_KEY, iso);
  } catch (err) {
    console.warn('[App] Could not write lastSyncedAt:', err);
  }
}

const ViewportContext =createContext<{ isMobile: boolean }>({ isMobile: false });
export const useViewport = () => useContext(ViewportContext);

function MainLayout() {
  const auth = useAuth();
  
  const currentUserId = auth.isAuthenticated 
    ? (auth.user?.profile?.sub || (auth.user?.profile as any)?.user_id || auth.user?.profile?.email) 
    : undefined;

  const backendUrl = import.meta.env.VITE_API_URL;

  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [pendingCoords, setPendingCoords] = useState<Coordinates | null>(null);
  
  const [dashboardView, setDashboardView] = useState<DashboardView>('bookmark');
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);

  const [listings, setListings] = useState<Listing[]>([]);

  // Guards the one-time startup sync (also prevents React StrictMode double-invoke from fetching twice).
  const hasInitialSyncedRef = useRef(false);
  // Persisting is blocked until the startup sync has hydrated state, so the initial [] never overwrites the cache.
  const [isCacheReady, setIsCacheReady] = useState(false);

  // Full fetch (used for first-ever load, clearing a search, and after deploy without a payload)
  const fetchListings = useCallback(async () => {
    try {
      console.log('[App] Fetching all listings from DynamoDB backend...');
      const syncStartedAt = new Date().toISOString();
      const res = await fetch(`${backendUrl}/api/listings`);
      if (!res.ok) throw new Error('Failed to fetch listings');
      const data: Listing[] = await res.json();
      console.log(`[App] Successfully fetched ${data.length} listings from DynamoDB:`, data);
      setListings(data);
      writeLastSyncedAt(syncStartedAt);
    } catch (err) {
      console.error('[App] Error fetching initial listings:', err);
    }
  }, [backendUrl]);

  // Startup sync: runs exactly once per page load.
  useEffect(() => {
    if (hasInitialSyncedRef.current) return;
    hasInitialSyncedRef.current = true;

    const cached = readListingCache();
    if (!cached) {
      // First ever load: fetch everything.
      fetchListings().finally(() => setIsCacheReady(true));
      return;
    }

    // Subsequent loads: render cached active listings immediately, then fetch only what's new.
    const cachedActive = cached.listings.filter(isActiveListing);
    setListings(cachedActive);
    setIsCacheReady(true);

    (async () => {
      try {
        const syncStartedAt = new Date().toISOString();
        console.log(`[App] Incremental sync since ${cached.lastSyncedAt}`);
        const res = await fetch(`${backendUrl}/api/listings?since=${encodeURIComponent(cached.lastSyncedAt)}`);
        if (!res.ok) throw new Error('Failed to fetch new listings');
        const fresh: Listing[] = await res.json();
        console.log(`[App] Incremental sync returned ${fresh.length} listings`);
        if (fresh.length > 0) {
          setListings((prev) => {
            const byId = new Map(prev.map((l) => [l.id, l]));
            fresh.forEach((l) => byId.set(l.id, l));
            return Array.from(byId.values());
          });
        }
        writeLastSyncedAt(syncStartedAt);
      } catch (err) {
        console.error('[App] Incremental sync failed, keeping cached listings:', err);
      }
    })();
  }, [backendUrl, fetchListings]);

  // Listings that are not expired; used for everything rendered (map pins and sidebar cards).
  // Recomputed whenever `listings` changes.
  const activeListings = useMemo(() => listings.filter(isActiveListing), [listings]);

  // Persist listings to localStorage. Local-only: no network calls and no state updates, so it cannot loop.
  useEffect(() => {
    if (!isCacheReady) return;
    writeListingCache(listings.filter(isActiveListing));
  }, [listings, isCacheReady]);

  // Frontend-only keyword search. `searchQuery` is already debounced by the Header.
  const [searchQuery, setSearchQuery] = useState('');

  // Lowercased title+description is computed once per listings change, not on every keystroke.
  const searchIndex = useMemo(
    () =>
      activeListings.map((l) => ({
        listing: l,
        haystack: `${l.title ?? ''} ${l.description ?? ''}`.toLowerCase(),
      })),
    [activeListings]
  );

  // Every whitespace-separated term must appear in the title or description. Null means "no active search".
  const searchResults = useMemo<Listing[] | null>(() => {
    const terms = searchQuery.toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return null;
    return searchIndex
      .filter(({ haystack }) => terms.every((t) => haystack.includes(t)))
      .map(({ listing }) => listing);
  }, [searchQuery, searchIndex]);

  const handleOpenBookmarks = () => {
    setSelectedListing(null);
    setPendingCoords(null);
    setDashboardView('bookmark');
    setIsSidebarOpen(true);
  };

  const handleToggleProfile = () => {
    if (!auth.isAuthenticated) {
      setIsLoginModalOpen(true);
      return;
    }
    setIsSidebarOpen((prev) => !prev);
  };

  const handleNodeAddedOnMap = (lat: number, lng: number) => {
    console.log('[App] New node location clicked on map at:', { lat, lng });
    setSelectedListing(null);
    setPendingCoords({ lat, lng });
    setDashboardView('create_edit');
    setIsSidebarOpen(true);
  };

  const handleMapNodeClick = async (listingId: string) => {
    try {
      console.log(`[App] Fetching listing details for ID: ${listingId}`);
      const res = await fetch(`${backendUrl}/api/listings/${listingId}`);
      if (res.status === 404) {
        // Stale entry (e.g. deleted elsewhere but still in the local cache): drop it so the ghost node disappears
        setListings((prev) => prev.filter((l) => l.id !== listingId));
        setSelectedListing((prev) => (prev?.id === listingId ? null : prev));
        alert('This listing no longer exists and has been removed from the map.');
        return;
      }
      if (!res.ok) throw new Error('Failed to fetch listing data from backend');
      
      const data: Listing = await res.json();
      setSelectedListing(data);
      setPendingCoords(null);
      setDashboardView('view');
      setIsSidebarOpen(true);
    } catch (err) {
      console.error('[App] Error loading listing node:', err);
      alert('Could not load details for this location.');
    }
  };

  const handleEditListing = (listing: Listing) => {
    setSelectedListing(listing);
    setPendingCoords(null);
    setDashboardView('create_edit');
    setIsSidebarOpen(true);
  };

  const handleSelectListing = (listing: Listing) => {
    setSelectedListing(listing);
    setDashboardView('view');
  };

  const handleCloseSidebar = () => {
    console.log('[App] Closing sidebar / resetting draft coordinates.');
    setPendingCoords(null);
    setSelectedListing(null);
    setIsSidebarOpen(false);
  };

  const handleDeploySuccess = (newListing?: Listing) => {
    console.log('[App] Listing successfully deployed to DynamoDB:', newListing);
    if (newListing) {
      setListings((prev) => {
        const index = prev.findIndex((item) => item.id === newListing.id);
        if (index !== -1) {
          const updated = [...prev];
          updated[index] = newListing;
          return updated;
        }
        return [...prev, newListing];
      });
      setSelectedListing(newListing);
      setDashboardView('view');
    } else {
      fetchListings();
      setIsSidebarOpen(false);
    }
    setPendingCoords(null);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const media = window.matchMedia('(max-width: 768px)');
    setIsMobile(media.matches);

    const listener = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    media.addEventListener('change', listener);
    
    return () => media.removeEventListener('change', listener);
  }, []);

  const handleLogout = () => {
    auth.removeUser(); 
    setIsSidebarOpen(false);
  };

  const handleOpenLoginModal = () => {
    setIsLoginModalOpen(true);
  };

  // Main chat route dispatcher
  const handleChat = (listing: Listing) => {
    setSelectedListing(listing);
    const isAuthor = listing.authorId === currentUserId;
    setDashboardView(isAuthor ? 'chat_directory' : 'chat');
    setIsSidebarOpen(true);
  };

  if (auth.isLoading) {
    return <div className="loading-screen">Loading authentication...</div>;
  }

  const avatarUrl = auth.isAuthenticated 
    ? getUserAvatarUrl(auth.user?.profile) 
    : null;
    
  return (
    <ViewportContext.Provider value={{ isMobile }}>
      <Routes>
        <Route 
          path="/" 
          element={
            <div style={{ display: 'flex', flexDirection: 'column', width: '100vw', height: '100vh', overflow: 'hidden' }}>
              
              <Header 
                onBookmarkClick={handleOpenBookmarks}
                onProfileClick={handleToggleProfile}
                onSearch={setSearchQuery}
                searchResults={searchResults}
                onSelectSearchResult={(l) => handleMapNodeClick(l.id)}
                userAvatarUrl={avatarUrl}
              />

              <div style={{ display: 'flex', flex: 1, position: 'relative', overflow: 'hidden' }}>
                
                <div style={{ flex: 1, minWidth: 0, height: '100%', position: 'relative' }}>
                  <OneMapSingapore 
                    listings={searchResults ?? activeListings}
                    currentUserId={currentUserId}
                    onNodeAdded={handleNodeAddedOnMap} 
                    onNodeClick={handleMapNodeClick}
                    pendingCoords={pendingCoords} 
                  />
                </div>

                {isSidebarOpen && (
                  <div style={{
                    width: isMobile ? '100%' : '450px',
                    flexShrink: 0,
                    boxSizing: 'border-box',
                    overflowX: 'hidden',
                    height: '100%',
                    backgroundColor: '#242424',
                    boxShadow: '-4px 0 15px rgba(0,0,0,0.5)',
                    overflowY: 'auto',
                    zIndex: 1100,
                    position: isMobile ? 'absolute' : 'relative',
                    right: 0,
                    transition: 'all 0.3s ease'
                  }}>
                    <Dashboard 
                      view={dashboardView}
                      setView={setDashboardView}
                      listings={activeListings}
                      setListings={setListings}
                      selectedListing={selectedListing}
                      onSelectListing={handleSelectListing}
                      onEditListing={handleEditListing}
                      onLogout={handleLogout} 
                      onChat={handleChat}
                      pendingCoords={pendingCoords}
                      onSuccess={handleDeploySuccess}
                      onClose={handleCloseSidebar}
                      onOpenLogin={handleOpenLoginModal}
                    />
                  </div>
                )}

              </div>

              <LoginModal 
                open={isLoginModalOpen} 
                onClose={() => setIsLoginModalOpen(false)} 
              />
            </div>
          } 
        />

        <Route 
          path="*" 
          element={<Navigate to="/" replace />} 
        />
      </Routes>
    </ViewportContext.Provider>
  );
}

export default function App() {
  return (
    <AuthProvider {...cognitoAuthConfig}>
      <MainLayout />
    </AuthProvider>
  );
}