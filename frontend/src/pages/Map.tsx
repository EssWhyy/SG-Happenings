import React, { useState, useCallback } from 'react';
import { GoogleMap, useJsApiLoader, OverlayView } from '@react-google-maps/api';
import TrainIcon from '@mui/icons-material/Train';
import RestaurantIcon from '@mui/icons-material/Restaurant';
import LocalParkIcon from '@mui/icons-material/Park';
import LocationCityIcon from '@mui/icons-material/LocationCity';
import SportsBasketballIcon from '@mui/icons-material/SportsBasketball';
import PersonIcon from '@mui/icons-material/Person';

import MapControls from '../components/MapControls';
import type { OverlayConfig } from '../components/MapControls';
import { MrtOverlay } from '../components/overlays/MrtOverlay';
import { MapNodeIcon, MapNodeTooltip, MAP_NODE_SIZE } from '../components/MapNode';
import type { Listing } from '../../../shared/apiContract';
import HawkerCentresOverlay from '../components/overlays/HawkerCentresOverlay';
import SportsFacilitiesOverlay from '../components/overlays/SportsFacilitiesOverlay';
import DistrictOverlay from '../components/overlays/DIstrictOverlay';

interface OneMapSingaporeProps {
  listings: Listing[];
  pendingCoords: { lat: number; lng: number } | null;
  currentUserId?: string;
  onNodeAdded: (lat: number, lng: number) => void;
  onNodeClick: (listingId: string) => void;
}

const SG_CENTER = { lat: 1.3521, lng: 103.8198 };
const SG_BOUNDS = {
  north: 1.4700,
  south: 1.1500,
  east: 104.0200,
  west: 103.6200,
};

const MAP_CONTAINER_STYLE = {
  width: '100%',
  height: '100%',
  backgroundColor: '#73b2e6',
};

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

export const OneMapSingapore: React.FC<OneMapSingaporeProps> = ({
  listings,
  pendingCoords,
  currentUserId,
  onNodeAdded,
  onNodeClick,
}) => {
  const { isLoaded, loadError } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: GOOGLE_MAPS_API_KEY,
  });

  const [addEventMode, setAddEventMode] = useState<boolean>(false);
  const [hoveredListingId, setHoveredListingId] = useState<string | null>(null);

  const [activeOverlays, setActiveOverlays] = useState<Record<string, boolean>>({
    districts: false,
    mrt: false,
    food: false,
    sports: false,
    parks: false,
    myNodesOnly: false,
  });

  const nodeOffset = useCallback(
    () => ({ x: 0, y: 0 }),
    []
  );

  const tooltipOffset = useCallback(() => ({ x: 0, y: 0 }), []);

  const toggleAddEventMode = () => {
    console.log('[Map] Toggling add event mode:', !addEventMode);
    setAddEventMode((prev) => !prev);
  };

  const handleToggleOverlay = (id: string) => {
    setActiveOverlays((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleMapClick = useCallback(
    (e: google.maps.MapMouseEvent) => {
      if (!addEventMode || !e.latLng) return;

      const lat = e.latLng.lat();
      const lng = e.latLng.lng();

      console.log('[Map] Map clicked at coords:', { lat, lng });
      onNodeAdded(lat, lng);
      setAddEventMode(false);
    },
    [addEventMode, onNodeAdded]
  );

  const overlayConfigs: OverlayConfig[] = [
    {
      id: 'myNodesOnly',
      name: 'My Posts Only',
      icon: <PersonIcon />,
      active: activeOverlays.myNodesOnly,
    },
    { id: 'districts', name: 'Neighbourhood Districts', icon: <LocationCityIcon />, active: activeOverlays.districts },
    { id: 'mrt', name: 'MRT Lines', icon: <TrainIcon />, active: activeOverlays.mrt },
    { id: 'food', name: 'Hawker Centres', icon: <RestaurantIcon />, active: activeOverlays.food },
    { id: 'sports', name: 'Sports Centres', icon: <SportsBasketballIcon />, active: activeOverlays.sports },
    { id: 'parks', name: 'Parks & Reserves', icon: <LocalParkIcon />, active: activeOverlays.parks },
  ];

  const visibleListings = listings.filter((listing) => {
    if (activeOverlays.myNodesOnly) {
      if (!currentUserId) return false;
      return listing.authorId === currentUserId;
    }
    return true;
  });

  if (loadError) return <div>Error loading Google Maps API</div>;
  if (!isLoaded) return <div>Loading Map...</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100vh', overflow: 'hidden' }}>
      {addEventMode && (
        <div
          style={{
            position: 'absolute',
            top: '60px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1000,
            background: 'rgba(0, 0, 0, 0.75)',
            color: 'white',
            padding: '8px 16px',
            borderRadius: '20px',
            pointerEvents: 'none',
          }}
        >
          Click anywhere on the map to add an event
        </div>
      )}

      <div style={{ width: '100%', height: 'calc(100vh - 50px)', position: 'relative' }}>
        <MapControls
          addEventMode={addEventMode}
          onToggleAddEventMode={toggleAddEventMode}
          overlays={overlayConfigs}
          onToggleOverlay={handleToggleOverlay}
        />

        <GoogleMap
          mapContainerStyle={MAP_CONTAINER_STYLE}
          center={SG_CENTER}
          zoom={13}
          onClick={handleMapClick}
          options={{
            restriction: { latLngBounds: SG_BOUNDS, strictBounds: true },
            minZoom: 12.8,
            maxZoom: 18,
            draggableCursor: addEventMode ? 'crosshair' : undefined,
            mapTypeControl: false,
            streetViewControl: false,
            zoomControl: true,
          }}
        >
          {activeOverlays.districts && <DistrictOverlay />}
          {activeOverlays.mrt && <MrtOverlay />}
          {activeOverlays.food && <HawkerCentresOverlay />}
          {activeOverlays.sports && <SportsFacilitiesOverlay />}

          {/* Render Filtered Saved Listings */}
          {visibleListings.map((listing) => {
            const isOwner = Boolean(currentUserId && listing.authorId === currentUserId);
            const isHovered = hoveredListingId === listing.id;

            return (
              <React.Fragment key={listing.id}>
                <OverlayView
                  position={{ lat: listing.latitude, lng: listing.longitude }}
                  mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
                  getPixelPositionOffset={nodeOffset}
                >
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      transform: 'translate(-50%, -50%)',
                      width: `${MAP_NODE_SIZE}px`,
                      height: `${MAP_NODE_SIZE}px`,
                      borderRadius: '50%',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      zIndex: isHovered ? 2 : 1,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onNodeClick(listing.id);
                    }}
                    onMouseEnter={() => setHoveredListingId(listing.id)}
                    onMouseLeave={() =>
                      setHoveredListingId((prev) => (prev === listing.id ? null : prev))
                    }
                  >
                    <MapNodeIcon
                      emoji={listing.emoji || '📍'}
                      type={listing.type}
                      isOwner={isOwner}
                    />
                  </div>
                </OverlayView>

                {isHovered && (
                  <OverlayView
                    position={{ lat: listing.latitude, lng: listing.longitude }}
                    mapPaneName={OverlayView.FLOAT_PANE}
                    getPixelPositionOffset={tooltipOffset}
                  >
                    <div style={{ position: 'relative', width: 0, height: 0, pointerEvents: 'none' }}>
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          bottom: MAP_NODE_SIZE / 2 + 8,
                          transform: 'translateX(-50%)',
                          pointerEvents: 'none',
                        }}
                      >
                        <MapNodeTooltip listing={listing} authorName={listing.authorName?.trim() || 'Unknown user'} />
                      </div>
                    </div>
                  </OverlayView>
                )}
              </React.Fragment>
            );
          })}

          {/* Render Uncommitted Draft Node */}
          {pendingCoords && pendingCoords.lat && pendingCoords.lng && (
            <OverlayView
              position={{ lat: pendingCoords.lat, lng: pendingCoords.lng }}
              mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
              getPixelPositionOffset={nodeOffset}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  transform: 'translate(-50%, -50%)',
                  width: `${MAP_NODE_SIZE}px`,
                  height: `${MAP_NODE_SIZE}px`,
                  borderRadius: '50%',
                  cursor: 'pointer',
                  opacity: 0.8,
                }}
              >
                <MapNodeIcon emoji="📍" type="Default" />
              </div>
            </OverlayView>
          )}
        </GoogleMap>
      </div>
    </div>
  );
};

export default OneMapSingapore;