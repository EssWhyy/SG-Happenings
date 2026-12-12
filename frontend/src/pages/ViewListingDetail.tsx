import React from 'react';
import {
  Box,
  Typography,
  IconButton,
  Button,
  Paper,
  CardMedia,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import PersonOutlineIcon from '@mui/icons-material/Person';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubble';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import DirectionsIcon from '@mui/icons-material/Directions';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ImageNotSupportedOutlinedIcon from '@mui/icons-material/ImageNotSupportedOutlined';

import type { Listing } from '../../../shared/apiContract';

interface ViewListingDetailProps {
  selectedListing?: Listing | null;
  cognitoUserId: string;
  authorName?: string;
  onEditListing?: (listing: Listing) => void;
  onClose?: () => void;
  onChat?: (listing: Listing) => void;
  isBookmarked?: boolean;
  onBookmark?: (listing: Listing) => void;
  onReport?: (listing: Listing) => void;
  onDelete?: (listing: Listing) => void;
}

export default function ViewListingDetail({
  selectedListing,
  cognitoUserId,
  authorName,
  onEditListing,
  onClose,
  onChat,
  isBookmarked = false,
  onBookmark,
  onReport,
  onDelete,
}: ViewListingDetailProps) {
  if (!selectedListing) {
    return (
      <Box sx={{ p: 3, textAlign: 'center', boxSizing: 'border-box' }}>
        <Typography color="text.secondary">No listing selected.</Typography>
      </Box>
    );
  }

  const isAuthor = selectedListing.authorId === cognitoUserId;
  const displayUserName = authorName?.trim() || selectedListing.authorName?.trim() || 'Unknown user';
  const districtText = selectedListing.district?.trim() || 'District unavailable';

  return (
    <Box
      sx={{
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
        mx: 'auto',
        p: 2,
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 1,
          minWidth: 0,
        }}
      >
        <IconButton
          onClick={onClose}
          aria-label="close"
          size="small"
          sx={{ flexShrink: 0 }}
        >
          <CloseIcon />
        </IconButton>

      </Box>

      <Box
        sx={{
          width: '100%',
          height: 200,
          borderRadius: 2,
          overflow: 'hidden',
          backgroundColor: 'action.hover',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: '1px solid',
          borderColor: 'divider',
        }}
      >
        {selectedListing.image ? (
          <CardMedia
            component="img"
            image={selectedListing.image}
            alt={selectedListing.title}
            sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 1,
              color: 'text.secondary',
            }}
          >
            <ImageNotSupportedOutlinedIcon sx={{ fontSize: 40 }} />
            <Typography variant="body2">Picture if any (else blank placeholder)</Typography>
          </Box>
        )}
      </Box>

      <Typography
        variant="h6"
        component="h2"
        sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}
      >
        ({selectedListing.type}) {selectedListing.title}
      </Typography>

      <Box
        sx={{
          display: 'flex',
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 2,
          alignItems: 'center',
          color: 'text.secondary',
          minWidth: 0,
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'row',
            gap: 0.5,
            alignItems: 'center',
            minWidth: 0,
          }}
        >
          <PersonOutlineIcon fontSize="small" sx={{ flexShrink: 0 }} />
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
            {displayUserName}
          </Typography>
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexDirection: 'row',
            gap: 0.5,
            alignItems: 'center',
            flexShrink: 0,
          }}
        >
          <CalendarTodayIcon fontSize="small" sx={{ flexShrink: 0 }} />
          <Typography variant="body2">
            {selectedListing.expiryDate
              ? new Date(selectedListing.expiryDate).toLocaleDateString()
              : 'N/A'}
          </Typography>
        </Box>
      </Box>

      <Box
        sx={{
          display: 'flex',
          flexDirection: 'row',
          gap: 0.5,
          alignItems: 'center',
          color: 'text.secondary',
          minWidth: 0,
        }}
      >
        <LocationOnOutlinedIcon fontSize="small" sx={{ flexShrink: 0 }} />
        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
          {districtText}
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'row', gap: 1.5, mt: 0.5 }}>
        <Button
          fullWidth
          variant="outlined"
          startIcon={<ChatBubbleOutlineIcon />}
          onClick={() => {
            if (onChat) onChat(selectedListing);
          }}
          sx={{ textTransform: 'none', py: 1 }}
        >
          {isAuthor ? 'View Chats' : 'Chat'}
        </Button>
        {isAuthor ? (
          <>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<EditIcon />}
              onClick={() => onEditListing && onEditListing(selectedListing)}
              sx={{ textTransform: 'none', py: 1 }}
            >
              Edit
            </Button>
            <Button
              fullWidth
              variant="outlined"
              color="error"
              startIcon={<DeleteIcon />}
              onClick={() => onDelete && onDelete(selectedListing)}
              sx={{ textTransform: 'none', py: 1 }}
            >
              Delete
            </Button>
          </>
        ) : (
          <Button
            fullWidth
            variant={isBookmarked ? 'contained' : 'outlined'}
            startIcon={isBookmarked ? <BookmarkIcon /> : <BookmarkBorderIcon />}
            onClick={() => onBookmark && onBookmark(selectedListing)}
            sx={{ textTransform: 'none', py: 1 }}
          >
            {isBookmarked ? 'Bookmarked' : 'Bookmark'}
          </Button>
        )}
      </Box>

      {!isAuthor && (
        <Button
          fullWidth
          variant="outlined"
          startIcon={<DirectionsIcon />}
          component="a"
          href={`https://www.google.com/maps/dir/?api=1&destination=${selectedListing.latitude},${selectedListing.longitude}`}
          target="_blank"
          rel="noopener noreferrer"
          sx={{ textTransform: 'none', py: 1 }}
        >
          How to get there
        </Button>
      )}

      <Paper
        variant="outlined"
        sx={{
          p: 2,
          minHeight: 480,
          borderRadius: 2,
          backgroundColor: 'background.paper',
          boxSizing: 'border-box',
        }}
      >
        <Typography variant="subtitle2" color="text.secondary" gutterBottom>
          Description
        </Typography>
        <Typography
          variant="body1"
          sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
        >
          {selectedListing.description || 'No description provided.'}
        </Typography>
      </Paper>

      <Button
        fullWidth
        variant="outlined"
        color="error"
        startIcon={<WarningAmberIcon />}
        onClick={() => onReport && onReport(selectedListing)}
        sx={{ textTransform: 'none', py: 1, mt: 1 }}
      >
        Report Event
      </Button>
    </Box>
  );
}