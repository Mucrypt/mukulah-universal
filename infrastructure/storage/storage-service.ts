# Multi-Provider Storage Service
# TypeScript implementation for blob storage with multiple providers
# Version: 1.0

import AWS from 'aws-sdk'
import { Client as MinioClient } from 'minio'
import sharp from 'sharp'
import crypto from 'crypto'
import path from 'path'

export interface StorageConfig {
  providers: {
    primary: StorageProviderConfig
    secondary?: StorageProviderConfig
    cdn?: CDNConfig
  }
  imageProcessing: {
    enabled: boolean
    formats: string[]
    sizes: ImageSize[]
    quality: number
  }
}

export interface StorageProviderConfig {
  type: 'aws-s3' | 'minio' | 'cloudflare-r2' | 'gcs'
  region?: string
  endpoint?: string
  accessKey: string
  secretKey: string
  bucket: string
  publicUrl?: string
}

export interface CDNConfig {
  provider: 'cloudflare' | 'aws-cloudfront' | 'fastly'
  baseUrl: string
  purgeEndpoint?: string
  apiKey?: string
}

export interface ImageSize {
  name: string
  width: number
  height?: number
  fit: 'cover' | 'contain' | 'fill' | 'inside' | 'outside'
}

export interface UploadOptions {
  folder?: string
  filename?: string
  contentType?: string
  isPublic?: boolean
  generateThumbnails?: boolean
  metadata?: Record<string, string>
}

export interface UploadResult {
  key: string
  url: string
  size: number
  contentType: string
  etag?: string
  thumbnails?: { [size: string]: string }
}

export abstract class StorageProvider {
  abstract upload(buffer: Buffer, key: string, options?: UploadOptions): Promise<UploadResult>
  abstract download(key: string): Promise<Buffer>
  abstract delete(key: string): Promise<void>
  abstract exists(key: string): Promise<boolean>
  abstract getUrl(key: string): string
  abstract getSignedUrl(key: string, expiresIn: number): Promise<string>
}

export class AWSStorageProvider extends StorageProvider {
  private s3: AWS.S3
  private config: StorageProviderConfig

  constructor(config: StorageProviderConfig) {
    super()
    this.config = config
    
    this.s3 = new AWS.S3({
      accessKeyId: config.accessKey,
      secretAccessKey: config.secretKey,
      region: config.region,
      endpoint: config.endpoint,
      s3ForcePathStyle: true,
    })
  }

  async upload(buffer: Buffer, key: string, options: UploadOptions = {}): Promise<UploadResult> {
    const params: AWS.S3.PutObjectRequest = {
      Bucket: this.config.bucket,
      Key: key,
      Body: buffer,
      ContentType: options.contentType || 'application/octet-stream',
      ACL: options.isPublic ? 'public-read' : 'private',
      Metadata: options.metadata || {},
    }

    const result = await this.s3.upload(params).promise()
    
    return {
      key,
      url: result.Location,
      size: buffer.length,
      contentType: params.ContentType!,
      etag: result.ETag,
    }
  }

  async download(key: string): Promise<Buffer> {
    const params = {
      Bucket: this.config.bucket,
      Key: key,
    }

    const result = await this.s3.getObject(params).promise()
    return result.Body as Buffer
  }

  async delete(key: string): Promise<void> {
    const params = {
      Bucket: this.config.bucket,
      Key: key,
    }

    await this.s3.deleteObject(params).promise()
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.s3.headObject({
        Bucket: this.config.bucket,
        Key: key,
      }).promise()
      return true
    } catch (error: any) {
      if (error.code === 'NotFound') {
        return false
      }
      throw error
    }
  }

  getUrl(key: string): string {
    if (this.config.publicUrl) {
      return `${this.config.publicUrl}/${key}`
    }
    
    return `https://${this.config.bucket}.s3.${this.config.region}.amazonaws.com/${key}`
  }

  async getSignedUrl(key: string, expiresIn: number): Promise<string> {
    const params = {
      Bucket: this.config.bucket,
      Key: key,
      Expires: expiresIn,
    }

    return this.s3.getSignedUrlPromise('getObject', params)
  }
}

export class MinioStorageProvider extends StorageProvider {
  private client: MinioClient
  private config: StorageProviderConfig

  constructor(config: StorageProviderConfig) {
    super()
    this.config = config
    
    const url = new URL(config.endpoint!)
    this.client = new MinioClient({
      endPoint: url.hostname,
      port: parseInt(url.port) || (url.protocol === 'https:' ? 443 : 80),
      useSSL: url.protocol === 'https:',
      accessKey: config.accessKey,
      secretKey: config.secretKey,
    })
  }

  async upload(buffer: Buffer, key: string, options: UploadOptions = {}): Promise<UploadResult> {
    const metadata = {
      'Content-Type': options.contentType || 'application/octet-stream',
      ...options.metadata,
    }

    await this.client.putObject(this.config.bucket, key, buffer, buffer.length, metadata)
    
    return {
      key,
      url: this.getUrl(key),
      size: buffer.length,
      contentType: options.contentType || 'application/octet-stream',
    }
  }

  async download(key: string): Promise<Buffer> {
    const stream = await this.client.getObject(this.config.bucket, key)
    const chunks: Buffer[] = []
    
    return new Promise((resolve, reject) => {
      stream.on('data', (chunk) => chunks.push(chunk))
      stream.on('end', () => resolve(Buffer.concat(chunks)))
      stream.on('error', reject)
    })
  }

  async delete(key: string): Promise<void> {
    await this.client.removeObject(this.config.bucket, key)
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.client.statObject(this.config.bucket, key)
      return true
    } catch (error: any) {
      if (error.code === 'NotFound') {
        return false
      }
      throw error
    }
  }

  getUrl(key: string): string {
    if (this.config.publicUrl) {
      return `${this.config.publicUrl}/${key}`
    }
    
    return `${this.config.endpoint}/${this.config.bucket}/${key}`
  }

  async getSignedUrl(key: string, expiresIn: number): Promise<string> {
    return this.client.presignedGetObject(this.config.bucket, key, expiresIn)
  }
}

export class ImageProcessor {
  private sizes: ImageSize[]
  private quality: number

  constructor(sizes: ImageSize[], quality: number = 80) {
    this.sizes = sizes
    this.quality = quality
  }

  async processImage(buffer: Buffer, originalKey: string): Promise<{ [size: string]: Buffer }> {
    const results: { [size: string]: Buffer } = {}
    
    // Original image optimization
    results.original = await sharp(buffer)
      .webp({ quality: this.quality })
      .toBuffer()

    // Generate different sizes
    for (const size of this.sizes) {
      const processed = sharp(buffer)
        .resize(size.width, size.height, { fit: size.fit })
        .webp({ quality: this.quality })

      results[size.name] = await processed.toBuffer()
    }

    return results
  }

  generateKey(originalKey: string, size: string, extension: string = 'webp'): string {
    const parsed = path.parse(originalKey)
    return `${parsed.dir}/${parsed.name}_${size}.${extension}`.replace(/^\//, '')
  }
}

export class MultiProviderStorageService {
  private primaryProvider: StorageProvider
  private secondaryProvider?: StorageProvider
  private imageProcessor?: ImageProcessor
  private config: StorageConfig

  constructor(config: StorageConfig) {
    this.config = config
    
    // Initialize providers
    this.primaryProvider = this.createProvider(config.providers.primary)
    
    if (config.providers.secondary) {
      this.secondaryProvider = this.createProvider(config.providers.secondary)
    }

    // Initialize image processor
    if (config.imageProcessing.enabled) {
      this.imageProcessor = new ImageProcessor(
        config.imageProcessing.sizes,
        config.imageProcessing.quality
      )
    }
  }

  private createProvider(config: StorageProviderConfig): StorageProvider {
    switch (config.type) {
      case 'aws-s3':
      case 'cloudflare-r2':
        return new AWSStorageProvider(config)
      case 'minio':
        return new MinioStorageProvider(config)
      default:
        throw new Error(`Unsupported storage provider: ${config.type}`)
    }
  }

  async upload(buffer: Buffer, options: UploadOptions = {}): Promise<UploadResult> {
    // Generate unique key if not provided
    const key = this.generateKey(options)
    
    // Detect content type if not provided
    if (!options.contentType) {
      options.contentType = this.detectContentType(buffer)
    }

    let result = await this.primaryProvider.upload(buffer, key, options)

    // Process images if enabled and file is an image
    if (this.imageProcessor && this.isImage(options.contentType)) {
      const processed = await this.imageProcessor.processImage(buffer, key)
      const thumbnails: { [size: string]: string } = {}

      // Upload processed images
      for (const [sizeName, processedBuffer] of Object.entries(processed)) {
        if (sizeName === 'original') {
          // Replace original with optimized version
          result = await this.primaryProvider.upload(processedBuffer, key, options)
        } else {
          const thumbnailKey = this.imageProcessor.generateKey(key, sizeName)
          await this.primaryProvider.upload(processedBuffer, thumbnailKey, options)
          thumbnails[sizeName] = this.primaryProvider.getUrl(thumbnailKey)
        }
      }

      result.thumbnails = thumbnails
    }

    // Upload to secondary provider if configured
    if (this.secondaryProvider) {
      try {
        await this.secondaryProvider.upload(buffer, key, options)
      } catch (error) {
        console.warn('Secondary provider upload failed:', error)
      }
    }

    return result
  }

  async download(key: string): Promise<Buffer> {
    try {
      return await this.primaryProvider.download(key)
    } catch (error) {
      if (this.secondaryProvider) {
        console.warn('Primary provider download failed, trying secondary:', error)
        return await this.secondaryProvider.download(key)
      }
      throw error
    }
  }

  async delete(key: string): Promise<void> {
    // Delete from primary provider
    await this.primaryProvider.delete(key)

    // Delete from secondary provider if configured
    if (this.secondaryProvider) {
      try {
        await this.secondaryProvider.delete(key)
      } catch (error) {
        console.warn('Secondary provider delete failed:', error)
      }
    }

    // Delete thumbnails if they exist
    if (this.imageProcessor) {
      for (const size of this.config.imageProcessing.sizes) {
        try {
          const thumbnailKey = this.imageProcessor.generateKey(key, size.name)
          await this.primaryProvider.delete(thumbnailKey)
          
          if (this.secondaryProvider) {
            await this.secondaryProvider.delete(thumbnailKey)
          }
        } catch (error) {
          // Ignore errors for thumbnails that might not exist
        }
      }
    }
  }

  async exists(key: string): Promise<boolean> {
    return await this.primaryProvider.exists(key)
  }

  getUrl(key: string): string {
    return this.primaryProvider.getUrl(key)
  }

  async getSignedUrl(key: string, expiresIn: number = 3600): Promise<string> {
    return await this.primaryProvider.getSignedUrl(key, expiresIn)
  }

  private generateKey(options: UploadOptions): string {
    const timestamp = Date.now()
    const random = crypto.randomBytes(8).toString('hex')
    const folder = options.folder || 'uploads'
    const filename = options.filename || `${timestamp}_${random}`
    
    return `${folder}/${filename}`.replace(/^\//, '')
  }

  private detectContentType(buffer: Buffer): string {
    // Simple content type detection based on file signatures
    const signatures: { [key: string]: string } = {
      '89504e47': 'image/png',
      'ffd8ffe0': 'image/jpeg',
      'ffd8ffe1': 'image/jpeg',
      'ffd8ffe2': 'image/jpeg',
      '47494638': 'image/gif',
      '52494646': 'image/webp',
      '25504446': 'application/pdf',
    }

    const hex = buffer.toString('hex', 0, 4)
    return signatures[hex] || 'application/octet-stream'
  }

  private isImage(contentType: string): boolean {
    return contentType.startsWith('image/')
  }
}

// Default configuration
export const defaultStorageConfig: StorageConfig = {
  providers: {
    primary: {
      type: 'minio',
      endpoint: 'http://minio:9000',
      accessKey: process.env.MINIO_ACCESS_KEY || 'mukulah_admin',
      secretKey: process.env.MINIO_SECRET_KEY || 'mukulah_storage_2025',
      bucket: 'mukulah-storage',
      publicUrl: process.env.MINIO_PUBLIC_URL || 'http://localhost:9000/mukulah-storage',
    },
  },
  imageProcessing: {
    enabled: true,
    formats: ['webp', 'jpg', 'png'],
    sizes: [
      { name: 'thumbnail', width: 150, height: 150, fit: 'cover' },
      { name: 'small', width: 300, height: 300, fit: 'cover' },
      { name: 'medium', width: 600, height: 600, fit: 'inside' },
      { name: 'large', width: 1200, height: 1200, fit: 'inside' },
    ],
    quality: 85,
  },
}