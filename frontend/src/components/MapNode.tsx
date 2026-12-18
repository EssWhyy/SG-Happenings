import React from 'react';

export interface MapNodeProps {
  listing: {
    title: string;
    type?: string;
    emoji?: string;
    expiryDate: string;
    [key: string]: any;
  };
  authorName: string;
  emoji?: string;
}


export const MAP_NODE_SIZE = 50;

const TYPE_COLORS: Record<string, string> = {
  Sale: '#23cc93',
  Event: '#8aade5',
  Wanted: '#eeb85c',
  Default: '#ffffff',
};


export const MapNodeIcon: React.FC<{ emoji?: string; type?: string; isOwner?: boolean;}> = ({ 
  emoji = "📍", 
  type = "Default",
  isOwner = false
}) => {
  const backgroundColor = TYPE_COLORS[type] || TYPE_COLORS.Default;

  return (
    <div
      style={{
        width: `${MAP_NODE_SIZE}px`,
        height: `${MAP_NODE_SIZE}px`,
        backgroundColor,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: `${MAP_NODE_SIZE / 2}px`,
        boxShadow: '0 2px 5px rgba(0,0,0,0.3)',
        border: isOwner ? '5px solid #16a34a' : '3px solid #ffffff',
        boxSizing: 'border-box',
      }}
    >
      {emoji}
    </div>
  );
};


export const MapNodeTooltip: React.FC<MapNodeProps> = ({
  listing,
  authorName,
}) => {
  const [imgError, setImgError] = React.useState(false);
  const formattedExpiry = new Date(listing.expiryDate).toLocaleDateString();
  const hasImage = Boolean(listing.image) && !imgError;

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        padding: '8px',
        borderRadius: '8px',
        minWidth: '180px',
        maxWidth: '220px',
        fontFamily: 'sans-serif',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.2)',
        border: '1px solid #e5e7eb',
      }}
    >
      {hasImage ? (
        <img
          src={listing.image}
          alt={listing.title}
          onError={() => setImgError(true)}
          style={{
            width: '100%',
            height: '70px',
            objectFit: 'cover',
            borderRadius: '6px',
            display: 'block',
            marginBottom: '8px',
          }}
        />
      ) : (
        <div
          style={{
            height: '70px',
            background: '#eee',
            borderRadius: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#666',
            fontSize: '12px',
            marginBottom: '8px',
          }}
        >
          No Thumbnail
        </div>
      )}
      <h4 style={{ margin: '0 0 4px 0', fontSize: '14px', color: '#333' }}>
        {listing.title}
      </h4>
      <p style={{ margin: '0 0 4px 0', fontSize: '12px', color: '#666' }}>
        By {authorName}
      </p>
      <p style={{ margin: '0', fontSize: '11px', color: '#999' }}>
        Expires: {formattedExpiry}
      </p>
    </div>
  );
};