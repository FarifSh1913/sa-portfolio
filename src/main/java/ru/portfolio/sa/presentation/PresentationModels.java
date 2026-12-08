package ru.portfolio.sa.presentation;

public final class PresentationModels {
    private PresentationModels() {}
    public record Project(Long id, String title, String description, String imageFileId, Integer sortOrder) {}
    public record MediaUpload(String mediaKey, String fileId, String fileName, String contentType) {}
}
