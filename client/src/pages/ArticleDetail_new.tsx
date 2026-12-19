import React from "react";
import { Link, useParams } from "wouter";
import { Share2, Check } from "lucide-react";

// 分享链接跟随当前访问域名，避免 www / 非 www 混用（iPhone 主屏幕 App 跨域会跳出到 Safari）
const BASE_URL = typeof window !== "undefined" ? window.location.origin : "https://jiangyuchen.cn";

// 文章数据类型定义
interface Article {
  id: number;
  title: string;
  tag?: string;
  content: React.ReactNode;
  posterUrl: string;
}

