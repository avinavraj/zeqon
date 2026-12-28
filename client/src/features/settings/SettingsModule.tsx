import React, { useState } from 'react';
import { useZeqon } from '../../app/providers/ZeqonContext';
import { ModuleHeader } from '../../components/ui/Primitives';
import { storageApi } from '../../lib/api';
import { AccountSquadCard } from './AccountSquadCard';
import { prepareAvatarUpload } from './avatarUpload';
import { DataDangerZoneCard } from './DataDangerZoneCard';
import { DataExportCard } from './DataExportCard';
import { HabitQuickEditCard } from './HabitQuickEditCard';
import { PillarManagerCard } from './PillarManagerCard';
import { ProfileCard } from './ProfileCard';
import { SurfacePracticeCard } from './SurfacePracticeCard';

export const SettingsModule: React.FC = () => {
  const { setAvatarUrl } = useZeqon();
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  const handleAvatarUpload = async (file: File) => {
    setUploadingMedia(true);
    setStorageError(null);
    try {
      const payload = await prepareAvatarUpload(file);
      const res = await storageApi.uploadAvatar(payload);
      setAvatarUrl(res.url);
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleAvatarRemove = async () => {
    setUploadingMedia(true);
    setStorageError(null);
    try {
      await storageApi.removeAvatar();
      setAvatarUrl(null);
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Could not remove photo'
      );
    } finally {
      setUploadingMedia(false);
    }
  };

  return (
    <div>
      <ModuleHeader
        eyebrow="System Preferences"
        title="Settings"
        subtitle="Edit your life pillars and colors, modify habits, switch themes, or wipe data to start clean."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 space-y-4">
          <ProfileCard
            uploadingMedia={uploadingMedia}
            storageError={storageError}
            onAvatarUpload={(file) => void handleAvatarUpload(file)}
            onAvatarRemove={() => void handleAvatarRemove()}
          />
          <PillarManagerCard />
          <HabitQuickEditCard />
        </div>

        <div className="xl:col-span-5 space-y-4">
          <SurfacePracticeCard />
          <DataDangerZoneCard />
          <DataExportCard />
          <AccountSquadCard
            uploadingMedia={uploadingMedia}
            storageError={storageError}
            onAvatarUpload={(file) => void handleAvatarUpload(file)}
            onAvatarRemove={() => void handleAvatarRemove()}
          />
        </div>
      </div>
    </div>
  );
};
