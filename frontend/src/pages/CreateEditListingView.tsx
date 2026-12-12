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

const MAX_ACTIVE_LISTINGS = 3;
const MIN_LEAD_MS = 30 * 60 * 1000;
const SGT_TIME_ZONE = 'Asia/Singapore';

// Formats a Date as "YYYY-MM-DDTHH:mm" in Singapore Time (SGT, UTC+8)
const toSgtInputValue = (d: Date): string => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SGT_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00';

  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
};

// Earliest allowed datetime: at least 30 minutes ahead of now (in SGT)
const getMinSgtDateTime = (nowMs: number = Date.now()): string =>
  toSgtInputValue(new Date(nowMs + MIN_LEAD_MS));

// Parses a "YYYY-MM-DDTHH:mm" string strictly as SGT (+08:00)
const parseSgtInputValue = (value: string): Date => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return new Date(NaN);
  const [, year, month, day, hour, minute] = match;
  return new Date(`${year}-${month}-${day}T${hour}:${minute}:00+08:00`);
};

// Default: one week from now (in SGT)
const defaultDateTime = (): string =>
  toSgtInputValue(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));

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
  const [minDateTime, setMinDateTime] = useState<string>(getMinSgtDateTime);
  const [eventDateTime, setEventDateTime] = useState<string>(defaultDateTime);
  const [district, setDistrict] = useState('');
  const [description, setDescription] = useState('');
  const [emoji, setEmoji] = useState('📍');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const auth = useAuth();

  useEffect(() => {
    const updateMin = () => setMinDateTime(getMinSgtDateTime());
    updateMin();
    const intervalId = window.setInterval(updateMin, 15_000);
    return () => window.clearInterval(intervalId);
  }, []);

  const clearForm = () => {
    setEditingListingId(null);
    setTitle('');
    setType('Sale');
    setEmoji('📍');
    setMinDateTime(getMinSgtDateTime());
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
        selectedListing.expiryDate ? toSgtInputValue(new Date(selectedListing.expiryDate)) : defaultDateTime()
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
    const parsedDate = parseSgtInputValue(eventDateTime);
    if (isNaN(parsedDate.getTime())) {
      setErrorMessage('Please enter a valid Date & Time.');
      return;
    }
    if (parsedDate.getTime() < Date.now() + MIN_LEAD_MS) {
      setErrorMessage('Please select a Date & Time at least 30 minutes ahead of current SGT.');
      return;
    }
    const expiryDate = parsedDate.toISOString();
    if (!editingListingId && !pendingCoords) {
      setErrorMessage('Please select a location on the map before creating a listing.');
      return;
    }

    // Limit each user to MAX_ACTIVE_LISTINGS active listings (editing an existing one doesn't add to the count)
    if (!editingListingId) {
      const now = Date.now();
      const activeCount = listings.filter(
        (item) => item.authorId === cognitoUserId && Date.parse(item.expiryDate) > now
      ).length;
      if (activeCount >= MAX_ACTIVE_LISTINGS) {
        setErrorMessage(`You can only have ${MAX_ACTIVE_LISTINGS} active listings at a time. Delete one or wait for one to expire.`);
        return;
      }
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    const currentListing = listings.find((item) => item.id === editingListingId);
    const latitude = pendingCoords ? pendingCoords.lat : (currentListing?.latitude ?? 1.3521);
    const longitude = pendingCoords ? pendingCoords.lng : (currentListing?.longitude ?? 103.8198);

    try {
      // Use the already-detected district, or resolve it now if detection hasn't finished yet
      // Display name from the SSO profile (e.g. Google); keep the stored name when editing if the profile has none
      const profile = auth.user?.profile;
      const claims = (profile ?? {}) as Record<string, unknown>;
      const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
      const fullName = [str(claims.given_name), str(claims.family_name)].filter(Boolean).join(' ');
      // Name-like claims first (Google gives `name`; native Cognito users often only have a username); email is the last resort
      const authorName =
        str(claims.name) ||
        fullName ||
        str(claims.preferred_username) ||
        str(claims['cognito:username']) ||
        str(claims.nickname) ||
        str(claims.email) ||
        str(currentListing?.authorName) ||
        undefined;

      const resolvedDistrict = district || (await getNearestDistrict(latitude, longitude));

      if (setStatusMessage) setStatusMessage('Deploying image to S3/CloudFront...');

      let imageUrl = existingImageUrl;
      if (selectedFile) imageUrl = await uploadImageToS3(selectedFile);

      if (editingListingId) {
        const payload = {
          title, type, district: resolvedDistrict, description,
          authorId: cognitoUserId, authorName, latitude, longitude, image: imageUrl,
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
          description, authorId: cognitoUserId, authorName, latitude, longitude, image: imageUrl,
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
              required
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
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { min: minDateTime },
          }}
        />

        {/* Description */}
        <TextField
          label="Description"
          multiline
          rows={12}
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
          {isSubmitting ? 'Saving...' : editingListingId ? 'Edit Listing' : 'Create Listing'}
        </Button>
      </Box>
    </Box>
  );
}