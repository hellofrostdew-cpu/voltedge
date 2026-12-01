import { ProductCategory } from './product';

export interface GuideFrontmatter {
  title: string;
  excerpt: string;
  publishedAt: string;
  updatedAt: string;
  author: string;
  authorRole: string;
  category: ProductCategory;
  coverImage: string;
  readingTime: string;
  featuredProducts: string[]; // Array of product slugs
}

export interface GuideHeading {
  id: string;
  text: string;
  level: number;
}

export interface Guide {
  slug: string;
  frontmatter: GuideFrontmatter;
  content: string;
  headings: GuideHeading[];
  views?: number;
}
