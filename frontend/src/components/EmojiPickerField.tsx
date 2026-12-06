// EmojiPickerField.tsx
import React, { useState } from 'react';
import { Box, ButtonBase, Popover, Tab, Tabs, TextField, Typography } from '@mui/material';

const EMOJI_REGEX = /^(\p{Extended_Pictographic}|\p{Emoji_Presentation})*$/u;

const CATEGORIES: Record<string, string[]> = {
  '📍 Places': ['📍', '🏠', '🏢', '🏫', '🏥', '🏪', '🏬', '🏛️', '⛪', '🕌', '🛕', '🏟️', '🎡', '🎢', '🏖️', '🏞️', '🌳', '⛰️', '🌉', '🚉', '🚌', '✈️', '🛍️', '🏝️'],
  '🍜 Food': ['🍜', '🍚', '🍛', '🍣', '🍕', '🍔', '🍟', '🌮', '🥗', '🍰', '🍩', '🍪', '☕', '🧋', '🍺', '🍷', '🥤', '🍦', '🍎', '🍉', '🥐', '🍢', '🥟', '🦀'],
  '🎉 Fun': ['🎉', '🎊', '🎵', '🎤', '🎸', '🎮', '🎨', '🎭', '🎬', '📚', '🎲', '🎯', '⚽', '🏀', '🏸', '🎾', '🏊', '🚴', '🧘', '🎣', '⛺', '🎁', '🎂', '🪩'],
  '💛 Cause': ['💛', '❤️', '💚', '💙', '🤝', '🙌', '👏', '🌱', '♻️', '🐶', '🐱', '🐾', '🌏', '🕊️', '🩸', '🧑‍🤝‍🧑', '🎗️', '📣', '🔔', '⭐', '✨', '🔥', '💡', '🛟'],
};

interface EmojiPickerFieldProps {
  value: string;
  onChange: (emoji: string) => void;
  width?: number;
}

export default function EmojiPickerField({ value, onChange, width = 85 }: EmojiPickerFieldProps) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [tab, setTab] = useState(0);
  const categoryNames = Object.keys(CATEGORIES);

  const handleTyped = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    if (v === '' || EMOJI_REGEX.test(v)) onChange(v);
  };

  const handlePick = (emoji: string) => {
    onChange(emoji);
    setAnchorEl(null);
  };

  return (
    <>
      <TextField
        label="Icon"
        size="small"
        sx={{ width, '& input': { cursor: 'pointer' } }}
        placeholder="📍"
        value={value}
        onChange={handleTyped}
        onClick={(e) => setAnchorEl(e.currentTarget)}
        slotProps={{
          htmlInput: { maxLength: 2, style: { textAlign: 'center', fontSize: '1.2rem' } },
        }}
      />
      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <Box sx={{ width: 300 }}>
          <Tabs
            value={tab}
            onChange={(_, v) => setTab(v)}
            variant="fullWidth"
            sx={{ minHeight: 36, borderBottom: '1px solid #e2e8f0' }}
          >
            {categoryNames.map((name) => (
              <Tab key={name} label={name.split(' ')[0]} title={name} sx={{ minWidth: 0, minHeight: 36, fontSize: '1.1rem' }} />
            ))}
          </Tabs>
          <Typography variant="caption" sx={{ display: 'block', px: 1.5, pt: 1, color: '#64748b', fontWeight: 700 }}>
            {categoryNames[tab].split(' ').slice(1).join(' ').toUpperCase()}
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', p: 1, gap: 0.25 }}>
            {CATEGORIES[categoryNames[tab]].map((emoji) => (
              <ButtonBase
                key={emoji}
                onClick={() => handlePick(emoji)}
                sx={{ fontSize: '1.4rem', p: 0.5, borderRadius: 1, '&:hover': { bgcolor: '#f1f5f9' } }}
              >
                {emoji}
              </ButtonBase>
            ))}
          </Box>
        </Box>
      </Popover>
    </>
  );
}
