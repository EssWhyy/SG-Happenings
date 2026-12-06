// CreateEditListingView.tsx
import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Button,
  IconButton,
  Divider,
  Stack,
  Alert
} from '@mui/material';

import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import SendIcon from '@mui/icons-material/Send';
import type { CreateEditListingResponse, Listing } from '../../../shared/apiContract';
import { useAuth } from 'react-oidc-context';
import EmojiPickerField from '../components/EmojiPickerField';
import { getNearestDistrict } from '../utils/nearestDistrict';

interface CreateEditListingViewProps {
  backendUrl: string;
  cognitoUserId: string;
  selectedListing?: Listing | null;
  pendingCoords: { lat: number; lng: number } | null;
  listings: Listing[];
  setListings: React.Dispatch<React.SetStateAction<Listing[]>>;
  onSuccess?: (newListing: Listing) => void;
  onClose?: () => void;
  setStatusMessage?: (msg: string) => void;
  onOpenLogin?: () => void;
}

// Formats a Date as "YYYY-MM-DDTHH:mm" in local time, as required by <input type="datetime-local">
const toLocalInputValue = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// Default: one week from now
const defaultDateTime = () => toLocalInputValue(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));

export default function CreateEditListingView({
  backendUrl,
  cognitoUserId,
  selectedListing,
  pendingCoords,
  listings,
  setListings,
  onSuccess,
  onClose,
  setStatusMessage,
  onOpenLogin
}: CreateEditListingViewProps) {
  const [editingListingId, setEditingListingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [type, setType] = useState('Sale');
  const [eventDateTime, setEventDateTime] = useState(defaultDateTime);
  const [district, setDistrict] = useState('');
  const [description, setDescription] = useState('');
  const [emoji, setEmoji] = useState('📍');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const auth = useAuth();

  const clearForm = () => {
    setEditingListingId(null);
    setTitle('');
    setType('Sale');
    setEmoji('📍');
    setEventDateTime(defaultDateTime());
    setDescription('');
    setSelectedFile(null);
    setImagePreview(null);
    setExistingImageUrl('');
    setErrorMessage(null);
  };

  useEffect(() => {
    if (selectedListing) {
      setEditingListingId(selectedListing.id);
      setTitle(selectedListing.title);
      setType(selectedListing.type);
      setEmoji(selectedListing.emoji || '📍');
      setEventDateTime(
        selectedListing.expiryDate ? toLocalInputValue(new Date(selectedListing.expiryDate)) : defaultDateTime()
      );
      setDescription(selectedListing.description || '');
      setExistingImageUrl(selectedListing.image || '');
      setImagePreview(selectedListing.image || null);
      setSelectedFile(null);
    } else {
      clearForm();
    }
  }, [selectedListing]);

  // Coordinates the listing will be saved with: a newly picked map point, else the edited listing's own
  const listingCoords = pendingCoords
    ? { lat: pendingCoords.lat, lng: pendingCoords.lng }
    : selectedListing
      ? { lat: selectedListing.latitude, lng: selectedListing.longitude }
      : null;
  const coordLat = listingCoords?.lat;
  const coordLng = listingCoords?.lng;

  // Auto-detect the nearest district whenever the coordinates change
  useEffect(() => {
    if (coordLat === undefined || coordLng === undefined) {
      setDistrict('');
      return;
    }
    let cancelled = false;
    setDistrict('');
    getNearestDistrict(coordLat, coordLng)
      .then((name) => { if (!cancelled) setDistrict(name); })
      .catch((err) => console.error('[CreateEditListing] District lookup failed:', err));
    return () => { cancelled = true; };
  }, [coordLat, coordLng]);

  const handleCancelOrClose = () => {
    clearForm();
    if (onClose) onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMessage('Please select a valid image file (PNG, JPG, WEBP).');
      e.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage('File size exceeds the 5 MB limit.');
      e.target.value = '';
      return;
    }

    setErrorMessage(null);
    setSelectedFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleRemoveImage = () => {
    setSelectedFile(null);
    setImagePreview(null);
    setExistingImageUrl('');
  };

  const uploadImageToS3 = async (file: File): Promise<string> => {
    const res = await fetch(`${backendUrl}/api/s3/presigned-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileType: file.type }),
    });

    if (!res.ok) throw new Error('Failed to obtain presigned upload URL.');
    const { uploadUrl, cdnUrl } = await res.json();

    const uploadRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file,
    });

    if (!uploadRes.ok) throw new Error('Failed to upload file to S3.');
    return cdnUrl;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !eventDateTime) {
      setErrorMessage('Please fill out both Title and Date & Time fields.');
      return;
    }
    const parsedDate = new Date(eventDateTime);
    if (isNaN(parsedDate.getTime())) {
      setErrorMessage('Please enter a valid Date & Time.');
      return;
    }
    const expiryDate = parsedDate.toISOString();
    if (!editingListingId && !pendingCoords) {
      setErrorMessage('Please select a location on the map before creating a listing.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    const currentListing = listings.find((item) => item.id === editingListingId);
    const latitude = pendingCoords ? pendingCoords.lat : (currentListing?.latitude ?? 1.3521);
    const longitude = pendingCoords ? pendingCoords.lng : (currentListing?.longitude ?? 103.8198);

    try {
      // Use the already-detected district, or resolve it now if detection hasn't finished yet
      const resolvedDistrict = district || (await getNearestDistrict(latitude, longitude));

      if (setStatusMessage) setStatusMessage('Deploying image to S3/CloudFront...');

      let imageUrl = existingImageUrl;
      if (selectedFile) imageUrl = await uploadImageToS3(selectedFile);

      if (editingListingId) {
        const payload = {
          title, type, district: resolvedDistrict, description,
          authorId: cognitoUserId, latitude, longitude, image: imageUrl,
          emoji: emoji || '📍',
          createdAt: currentListing?.createdAt,
          expiryDate,
        };

        const response = await fetch(`${backendUrl}/api/listings/${editingListingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!response.ok) throw new Error('Failed to update listing');
        const data: CreateEditListingResponse = await response.json();

        if (data.success) {
          setListings(prev => prev.map(item => item.id === editingListingId ? data.listing : item));
          clearForm();
          if (onSuccess) onSuccess(data.listing);
        }
      } else {
        const payload = {
          title, type, emoji: emoji || '📍', district: resolvedDistrict,
          description, authorId: cognitoUserId, latitude, longitude, image: imageUrl,
          expiryDate,
        };

        const response = await fetch(`${backendUrl}/api/listings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!response.ok) throw new Error('Failed to create listing');
        const data: CreateEditListingResponse = await response.json();

        if (data.success) {
          clearForm();
          if (onSuccess) onSuccess(data.listing);
        }
      }
    } catch (err) {
      console.error('[Dashboard] Deploy error:', err);
      setErrorMessage('Error saving listing or uploading image to AWS.');
    } finally {
      setIsSubmitting(false);
      if (setStatusMessage) setStatusMessage('Listings synced successfully with AWS backend.');
    }
  };

  if (!auth.isAuthenticated) {
    return (
      <Box
        sx={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          textAlign: 'center',
          p: 4,
          bgcolor: '#ffffff',
          color: '#1e293b',
          boxSizing: 'border-box',
          gap: 2,
        }}
      >
        <Typography variant="h6" sx={{ fontWeight: 600, color: '#0f172a', maxWidth: '300px' }}>
          Please login to Create listings on SG Happenings!
        </Typography>
        <Button
          variant="contained"
          onClick={onOpenLogin}
          sx={{
            textTransform: 'none',
            fontWeight: 600,
            px: 3,
            bgcolor: '#2563eb',
            '&:hover': { bgcolor: '#1d4ed8' },
          }}
        >
          Open Login
        </Button>
      </Box>
    );
  }

  return (
    <Box
      component="form"
      onSubmit={handleSubmit}
      noValidate
      sx={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: '#ffffff',
        color: '#1e293b',
        boxSizing: 'border-box',
      }}
    >
      {/* Header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 3,
          py: 2,
        }}
      >
        <Typography variant="h6" sx={{ fontWeight: 700, color: '#0f172a' }}>
          {editingListingId ? '✏️ Edit Listing' : '✨ Create New Listing'}
        </Typography>
        <IconButton
          size="small"
          onClick={handleCancelOrClose}
          aria-label="close"
          sx={{
            color: '#64748b',
            fontSize: '1rem',
            fontWeight: 'bold',
            lineHeight: 1,
            p: 0.75,
            '&:hover': { color: '#0f172a', bgcolor: '#f1f5f9' },
          }}
        >
          ✕
        </IconButton>
      </Box>

      <Divider />

      {/* Form Content Area with Scrolling */}
      <Box
        sx={{
          flex: 1,
          overflowY: 'auto',
          px: 3,
          py: 2.5,
          display: 'flex',
          flexDirection: 'column',
          gap: 2.2,
        }}
      >
        {errorMessage && (
          <Alert severity="error" onClose={() => setErrorMessage(null)}>
            {errorMessage}
          </Alert>
        )}

        {/* Image Upload Area */}
        <Box>
          <Typography variant="caption" sx={{ display: 'block', mb: 0.75, fontWeight: 700, color: '#475569', letterSpacing: 0.5 }}>
            LISTING IMAGE (MAX 5MB)
          </Typography>

          {imagePreview ? (
            <Box
              sx={{
                position: 'relative',
                width: '100%',
                height: 150,
                borderRadius: 2,
                overflow: 'hidden',
                border: '1px solid #e2e8f0',
              }}
            >
              <Box
                component="img"
                src={imagePreview}
                alt="Listing Preview"
                sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
              <IconButton
                size="small"
                onClick={handleRemoveImage}
                sx={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  bgcolor: 'rgba(15, 23, 42, 0.75)',
                  color: '#ffffff',
                  fontSize: '0.85rem',
                  p: 0.75,
                  '&:hover': { bgcolor: 'rgba(15, 23, 42, 0.95)' },
                }}
              >
                ✕
              </IconButton>
            </Box>
          ) : (
            <Button
              component="label"
              variant="outlined"
              fullWidth
              startIcon={<CloudUploadIcon />}
              sx={{
                py: 2,
                borderStyle: 'dashed',
                borderWidth: 1.5,
                borderColor: '#cbd5e1',
                color: '#64748b',
                textTransform: 'none',
                fontWeight: 500,
                bgcolor: '#f8fafc',
                '&:hover': { borderColor: '#3b82f6', bgcolor: '#f0f9ff', borderStyle: 'dashed' },
              }}
            >
              Choose Image
              <input type="file" accept="image/*" hidden onChange={handleFileChange} />
            </Button>
          )}
        </Box>

        {/* Title and Icon Row */}
        <Stack direction="row" spacing={1.5}>
          <TextField
            label="Title"
            required
            fullWidth
            size="small"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <EmojiPickerField value={emoji} onChange={setEmoji} />
        </Stack>

        {/* Type & District Row */}
        <Stack direction="row" spacing={1.5}>
          <FormControl fullWidth size="small">
            <InputLabel id="type-select-label">Type</InputLabel>
            <Select
              labelId="type-select-label"
              value={type}
              label="Type"
              onChange={(e) => setType(e.target.value)}
            >
              <MenuItem value="Hangout">Hangout</MenuItem>
              <MenuItem value="Event">Event</MenuItem>
              <MenuItem value="Cause">Cause</MenuItem>
            </Select>
          </FormControl>

          <TextField
            label="District"
            fullWidth
            size="small"
            value={district || (listingCoords ? 'Detecting...' : 'Select a location on the map')}
            slotProps={{ input: { readOnly: true } }}
          />
        </Stack>

        {/* Date & Time */}
        <TextField
          label="Date & Time"
          type="datetime-local"
          required
          fullWidth
          size="small"
          value={eventDateTime}
          onChange={(e) => setEventDateTime(e.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />

        {/* Description */}
        <TextField
          label="Description"
          multiline
          rows={25}
          fullWidth
          size="small"
          placeholder="Talk about your event or hangout! Give a clear overview and include details if needed!"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Box>

      <Divider />

      {/* Sticky Bottom Actions */}
      <Box
        sx={{
          px: 3,
          py: 2,
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
          gap: 1.5,
          bgcolor: '#ffffff',
        }}
      >
        <Button
          variant="text"
          disabled={isSubmitting}
          onClick={handleCancelOrClose}
          sx={{ textTransform: 'none', color: '#64748b', '&:hover': { color: '#0f172a' } }}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant="contained"
          disabled={isSubmitting}
          endIcon={<SendIcon />}
          sx={{
            textTransform: 'none',
            fontWeight: 600,
            px: 2.5,
            bgcolor: '#2563eb',
            '&:hover': { bgcolor: '#1d4ed8' },
          }}
        >
          {isSubmitting ? 'Saving...' : editingListingId ? 'Push Update Payload' : 'Deploy to Master DB'}
        </Button>
      </Box>
    </Box>
  );
}