/**
 * Type definitions for button and image extractions
 */

export type ActionType = 
  | 'booking' 
  | 'contact' 
  | 'purchase' 
  | 'signup' 
  | 'subscribe'
  | 'download'
  | 'other';

export type ImageType = 
  | 'content' 
  | 'logo' 
  | 'hero' 
  | 'product' 
  | 'decorative' 
  | 'other';

export interface ButtonAction {
  text: string;
  href?: string;
  actionType: ActionType;
  selector?: string; // CSS selector for the button element
  context?: string; // Surrounding text/context
  confidence?: number; // Classification confidence score (0-1)
  metadata?: {
    [key: string]: any;
  };
}

export interface PageImage {
  src: string; // Absolute URL
  alt?: string;
  title?: string;
  type: ImageType;
  context?: string; // Surrounding text/context
  dimensions?: {
    width?: number;
    height?: number;
  };
  metadata?: {
    [key: string]: any;
  };
}
