package com.ladduzabardast.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

@CapacitorPlugin(name = "InvoiceDownloads", permissions = {
    @Permission(alias = "downloads", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE })
})
public class InvoiceDownloadsPlugin extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("downloads") != PermissionState.GRANTED) {
            requestPermissionForAlias("downloads", call, "storagePermission");
            return;
        }
        writeDownload(call);
    }

    @PermissionCallback
    private void storagePermission(PluginCall call) {
        if (getPermissionState("downloads") == PermissionState.GRANTED) writeDownload(call);
        else call.reject("Allow storage access to save the file to Downloads.");
    }

    private void writeDownload(PluginCall call) {
        String name = call.getString("name", "");
        String data = call.getString("data", "");
        if (!name.matches("[a-zA-Z0-9-]{1,100}\\.(pdf|zip|xlsx)") || data.isEmpty()) {
            call.reject("Invalid download.");
            return;
        }
        String type = name.endsWith(".xlsx")
                ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                : name.endsWith(".pdf") ? "application/pdf" : "application/zip";
        try {
            byte[] bytes = Base64.decode(data, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) saveScoped(name, type, bytes);
            else saveLegacy(name, type, bytes);
            call.resolve();
        } catch (IOException | IllegalArgumentException | SecurityException error) {
            call.reject("Could not save the file to Downloads.", error);
        }
    }

    private void saveScoped(String name, String type, byte[] bytes) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, name);
        values.put(MediaStore.Downloads.MIME_TYPE, type);
        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
        values.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri file = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (file == null) throw new IOException("Could not create download");
        boolean complete = false;
        try {
            try (OutputStream output = resolver.openOutputStream(file)) {
                if (output == null) throw new IOException("Could not open download");
                output.write(bytes);
            }
            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            if (resolver.update(file, values, null, null) != 1) throw new IOException("Could not publish download");
            complete = true;
        } finally {
            if (!complete) resolver.delete(file, null, null);
        }
    }

    private void saveLegacy(String name, String type, byte[] bytes) throws IOException {
        File folder = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("Could not open Downloads");
        File file = new File(folder, name);
        int dot = name.lastIndexOf('.');
        for (int copy = 1; !file.createNewFile(); copy++) {
            file = new File(folder, name.substring(0, dot) + " (" + copy + ")" + name.substring(dot));
        }
        try (FileOutputStream output = new FileOutputStream(file)) {
            output.write(bytes);
        } catch (IOException error) {
            file.delete();
            throw error;
        }
        MediaScannerConnection.scanFile(getContext(), new String[]{file.getPath()}, new String[]{type}, null);
    }
}
