import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminLocaleProvider } from '@/context/admin-locale-context';
import { MedicineImageUploader } from '../medicine-image-uploader';

describe('MedicineImageUploader', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock-preview-url');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('validates allowed image formats and 5 MB max file size before accepting files', () => {
    const onSelectFile = vi.fn();
    const onRemoveImage = vi.fn();

    const { container } = render(
      <AdminLocaleProvider>
        <MedicineImageUploader
          onSelectFile={onSelectFile}
          onRemoveImage={onRemoveImage}
        />
      </AdminLocaleProvider>
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    // Unsupported format rejected
    const badFile = new File(['<svg />'], 'icon.svg', { type: 'image/svg+xml' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(onSelectFile).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/JPEG, PNG, or WebP/i);

    // Oversized file (> 5 MB) rejected
    const oversized = new File([new Uint8Array(5 * 1024 * 1024 + 10)], 'huge.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [oversized] } });
    expect(onSelectFile).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/5 MB/i);

    // Valid WebP accepted
    const validFile = new File([new Uint8Array([0x52, 0x49, 0x46, 0x46])], 'box.webp', {
      type: 'image/webp',
    });
    fireEvent.change(fileInput, { target: { files: [validFile] } });
    expect(onSelectFile).toHaveBeenCalledWith(validFile);
  });

  it('displays preview with replace and remove controls when an image is present', () => {
    const onSelectFile = vi.fn();
    const onRemoveImage = vi.fn();

    render(
      <AdminLocaleProvider>
        <MedicineImageUploader
          imageUrl="https://res.cloudinary.com/demo/image/upload/v1/smartmed-qr/medicines/med.webp"
          onSelectFile={onSelectFile}
          onRemoveImage={onRemoveImage}
        />
      </AdminLocaleProvider>
    );

    const preview = screen.getByRole('img', { name: /Medicine product preview/i });
    expect(preview).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/image/upload/v1/smartmed-qr/medicines/med.webp'
    );

    fireEvent.click(screen.getByRole('button', { name: /Remove Image/i }));
    expect(onRemoveImage).toHaveBeenCalledTimes(1);
  });
});
