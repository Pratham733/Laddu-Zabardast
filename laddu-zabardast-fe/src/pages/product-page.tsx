import { useEffect, useState } from "react";
import Image from "next/image";
import { ProductReviews, ReviewSummary, useProductReviews } from "@/components/product-reviews";
import { ProductFoodDetails } from "@/components/product-food-details";
import { SweetenerSelect } from "@/components/sweetener-select";
import { ProductDeliveryCheck } from "@/components/delivery-estimate";
import type { Product, Sweetener } from "@/models/product";
import { sweetenerOptions } from "@/lib/sweeteners";
import { boxPieceCount, ladduPiecePriceLabel } from "@/lib/laddu-box-pricing";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button-new";
import { toast, useCart, useWishlist } from "@/hooks";
import { ProductCard } from "@/components/product-card";
import {
  getProductById,
  getProducts,
} from "@/routes/products";
import { Container, Column, Row, Box, Section } from "@/components/ui/layout";

const productAction = "h-11 rounded-xl px-4 font-semibold shadow-none";
const primaryAction = `${productAction} bg-orange-700 text-white hover:bg-orange-800`;

interface PageProps {
  params: {
    productId: string;
  };
}

export default function Page({ params }: PageProps) {
  return <ProductDetails key={params.productId} productId={params.productId} />;
}

function ProductDetails({ productId }: PageProps["params"]) {
  const [product, setProduct] = useState<Product | null>(null);
  const [sweetener, setSweetener] = useState<Sweetener>();
  const [packId, setPackId] = useState("");
  const [productLoading, setProductLoading] = useState(true);
  const navigate = useNavigate();
  const { addToCart, isInitialised: cartReady } = useCart();
  const { wishlist, addToWishlist, removeFromWishlist, isInitialised: wishlistReady } = useWishlist();
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const reviews = useProductReviews(product ? productId : undefined);

  useEffect(() => {
    let active = true;
    setProductLoading(true);
    setProduct(null);
    setSweetener(undefined);
    setPackId("");
    getProductById(productId)
      .then(({ product }) => { if (active) setProduct(product); })
      .catch((error) => { if (active) console.error("Could not load product:", error); })
      .finally(() => { if (active) setProductLoading(false); });
    return () => { active = false; };
  }, [productId]);

  // Fetch related products by category
  useEffect(() => {
    if (!product) return;
    let active = true;
    getProducts(product.category)
      .then((data) => {
        const related = (data.products || [])
          .filter(
            (p: Product) =>
              p.category === product.category && p.id !== product.id,
          )
          .slice(0, 4);
        if (active) setRelatedProducts(related);
      })
      .catch(console.error);
    return () => { active = false; };
  }, [product]);

  if (productLoading) return <Container className="p-8 text-center">Loading product…</Container>;

  if (!product) {
    return (
      <Container className="p-8 text-center text-red-500">
        Product not found.
      </Container>
    );
  }

  const options = sweetenerOptions(product);
  const option = options.find(entry => entry.value === sweetener) ?? options[0];
  const pack = product.packSizes?.find(size => size.id === packId);
  const price = pack ? (Math.round(pack.price * 100) + Math.round((option?.addOn ?? 0) * 100)) / 100 : option?.price ?? product.price;
  const pieces = product.category === "laddu" ? boxPieceCount(pack?.label ?? product.weight) : undefined;
  const available = product.available !== false;
  const saved = wishlist.some((item) => item.id === product.id);
  return (
    <Container className="max-w-6xl px-4 py-4 sm:p-6 md:p-8">
      <Box className="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-8">
        <Box className="relative aspect-square">
          <Image
            src={product.imageUrl}
            alt={product.name}
            fill
            className="object-cover rounded-lg"
            priority
          />
        </Box>
        <Column className="min-w-0 break-words">
          <h1 className="text-3xl font-bold">{product.name}</h1>
          <ReviewSummary reviews={reviews.items} />
          <p className="mb-4 flex flex-wrap items-baseline gap-x-3 text-xl">
            ₹{price.toFixed(2)}
            {pieces && <span className="text-sm text-muted-foreground">{ladduPiecePriceLabel({ count: pieces, price })}</span>}
          </p>
          <p className="mb-2 text-sm text-muted-foreground">
            {product.category === "laddu" ? "Laddus" : product.category === "pickle" ? "Pickles" : "Gift boxes"}
            {(pack?.label || product.weight) && ` · ${pack?.label || product.weight}`}
          </p>
          <p className="mb-4 text-sm font-medium" role="status">{available ? "In stock" : "Out of stock"}</p>
          <Box className="prose max-w-none mb-6">
            <h2 className="mb-2 font-semibold">Description</h2>
            <p className="whitespace-pre-wrap">{product.description || "No description available."}</p>
          </Box>
          {!!product.packSizes?.length && <label className="mb-4 block min-w-0 max-w-xs text-sm font-medium">
            Size
            <select className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-2"
              value={pack?.id ?? ""} onChange={event => setPackId(event.target.value)}>
              <option value="">{product.weight || "Standard size"}</option>
              {product.packSizes.map(size => <option key={size.id} value={size.id}>{size.label}</option>)}
            </select>
          </label>}
          {product.category === "laddu" && <div className="mb-4"><SweetenerSelect product={product} value={option?.value} onChange={setSweetener} disabled={!available} /></div>}
          <ProductFoodDetails product={product} sweetener={option?.value} />
          <ProductDeliveryCheck price={price} />
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Button type="button" className={primaryAction} disabled={!available || !product.id}
              onClick={() => navigate(`/checkout?${new URLSearchParams({ buyNow: productId, ...(option ? { sweetener: option.value } : {}), ...(pack ? { pack: pack.id } : {}) })}`)}>
              Buy Now
            </Button>
            <Button type="button" variant="outline" className={productAction} disabled={!available || !product.id || !cartReady}
              onClick={() => {
                addToCart(product, option?.value, pack);
                toast({ title: `${product.name} added to cart` });
              }}>
              Add to Cart
            </Button>
            <Button type="button" variant="outline" className={`col-span-2 ${productAction}`} disabled={!product.id || !wishlistReady} aria-pressed={saved}
              onClick={() => saved ? removeFromWishlist(product) : addToWishlist(product)}>
              {saved ? "Remove from Wishlist" : "Add to Wishlist"}
            </Button>
          </div>
        </Column>
      </Box>
      <ProductReviews productId={productId} reviews={reviews} />
      <Section className="mt-16">
        <h2 className="text-2xl font-bold mb-8">Related Products</h2>
        <Box className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-6">
          {relatedProducts.map((p) => (
            <Box key={p.id}>
              <ProductCard product={p} />
            </Box>
          ))}
        </Box>
      </Section>
    </Container>
  );
}
