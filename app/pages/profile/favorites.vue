<script setup lang="ts">
import { formatPriceFromCent } from '~/utils/format';
import PageHeader from '~/components/ui/PageHeader.vue';
import { useFavoriteApi } from '~/composables/api/favorite';
import type { FavoriteItem } from '~/composables/api/favorite';
import { useFavoriteStore } from '~/stores/favorite';
import { useAuthStore } from '~/stores/auth';

const { listPages, remove } = useFavoriteApi();
const favoriteStore = useFavoriteStore();
const auth = useAuthStore();
/** 价格展示开关：关闭时隐藏收藏商品价格 */
const { priceEnabled } = usePriceSwitch();

const isLoading = ref(true);
const error = ref(false);
const activeTab = ref<'product' | 'article'>('product');
const favorites = ref<FavoriteItem[]>([]);

const productFavorites = computed(() => favorites.value.filter((f) => f.item_type === 'product'));
const articleFavorites = computed(() => favorites.value.filter((f) => f.item_type === 'article'));

const displayItems = computed(() =>
  activeTab.value === 'product' ? productFavorites.value : articleFavorites.value
);

function favoritePrice(item: FavoriteItem) {
  if (item.item_type !== 'product' || !item.item_detail) return '';
  const { price, sale_price: sale } = item.item_detail;
  return formatPriceFromCent(sale && sale > 0 && sale < price ? sale : price);
}

const loadFavorites = async () => {
  const session = auth.sessionVersion;
  if (!auth.isAuthenticated) {
    isLoading.value = false;
    return;
  }
  isLoading.value = true;
  error.value = false;
  try {
    const records: FavoriteItem[] = [];
    for await (const page of listPages()) {
      if (session !== auth.sessionVersion) return;
      records.push(...page);
    }
    if (session === auth.sessionVersion) favorites.value = records;
  } catch {
    if (session === auth.sessionVersion) error.value = true;
  } finally {
    if (session === auth.sessionVersion) isLoading.value = false;
  }
};

const handleRemove = async (item: FavoriteItem) => {
  const session = auth.sessionVersion;
  try {
    const { removed_count } = await remove({ favorite_ids: [item.id] });
    if (session !== auth.sessionVersion) return;
    if (!removed_count) {
      favoriteStore.invalidate();
      await loadFavorites();
      return;
    }
    favorites.value = favorites.value.filter((f) => f.id !== item.id);
    // 同步全局缓存：返回列表/详情页时收藏态立即一致，无需重新查询
    if (item.item_code) favoriteStore.markRemoved(item.item_type, item.item_code);
    const toast = useToast();
    toast.add({ id: 'fav-remove-success', title: '已取消收藏', color: 'success' });
  } catch {
    // 只读提醒及接口错误由 useApi 统一处理。
  }
};

onMounted(loadFavorites);
watch(
  () => auth.sessionVersion,
  () => {
    favorites.value = [];
    error.value = false;
    void loadFavorites();
  }
);
</script>

<template>
  <div>
    <PageHeader title="我的收藏" subtitle="管理收藏的商品、文章与角色图鉴" class="mt-2" />

    <!-- 图鉴进度提示：跳转图鉴页 -->
    <NuxtLink
      to="/profile/collection"
      class="flex items-center justify-between bg-skin-card rounded-2xl px-5 py-4 mb-4 transition-all group"
      :style="{ boxShadow: 'var(--skin-shadow-sm)' }"
    >
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-skin-soft flex items-center justify-center">
          <span class="i-carbon-grid w-5 h-5 text-skin" />
        </div>
        <div>
          <p class="text-sm font-medium text-fg">角色图鉴</p>
          <p class="text-xs text-fg-subtle mt-0.5">收藏的角色会自动点亮图鉴</p>
        </div>
      </div>
      <span
        class="text-fg-subtle group-hover:text-skin transition-colors flex items-center gap-1 text-sm"
      >
        查看进度
        <span class="i-carbon-chevron-right w-4 h-4" />
      </span>
    </NuxtLink>

    <!-- Tabs -->
    <div class="bg-surface rounded-2xl shadow-sm mb-6 overflow-hidden">
      <div class="flex">
        <button
          class="flex-1 relative flex items-center justify-center gap-2 px-6 py-4 text-sm font-medium transition-colors duration-200"
          :class="
            activeTab === 'product'
              ? 'text-skin-strong bg-skin-soft/50'
              : 'text-fg-muted hover:text-fg hover:bg-surface-muted'
          "
          @click="activeTab = 'product'"
        >
          <span class="i-carbon-shopping-cart w-4 h-4" />
          商品
          <span
            class="min-w-[20px] h-5 px-1.5 rounded-full text-xs font-medium flex items-center justify-center"
            :class="
              activeTab === 'product' ? 'bg-skin text-on-skin' : 'bg-surface-muted text-fg-subtle'
            "
          >
            {{ productFavorites.length }}
          </span>
          <span
            v-if="activeTab === 'product'"
            class="absolute bottom-0 left-0 right-0 h-0.5 bg-skin-tab rounded-full"
          />
        </button>
        <button
          class="flex-1 relative flex items-center justify-center gap-2 px-6 py-4 text-sm font-medium transition-colors duration-200"
          :class="
            activeTab === 'article'
              ? 'text-skin-strong bg-skin-soft/50'
              : 'text-fg-muted hover:text-fg hover:bg-surface-muted'
          "
          @click="activeTab = 'article'"
        >
          <span class="i-carbon-document w-4 h-4" />
          文章
          <span
            class="min-w-[20px] h-5 px-1.5 rounded-full text-xs font-medium flex items-center justify-center"
            :class="
              activeTab === 'article' ? 'bg-skin text-on-skin' : 'bg-surface-muted text-fg-subtle'
            "
          >
            {{ articleFavorites.length }}
          </span>
          <span
            v-if="activeTab === 'article'"
            class="absolute bottom-0 left-0 right-0 h-0.5 bg-skin-tab rounded-full"
          />
        </button>
      </div>
    </div>

    <!-- Loading -->
    <ProfileLoading v-if="isLoading" label="正在加载收藏…" />

    <!-- Error -->
    <div v-else-if="error" class="text-center py-20">
      <div
        class="w-16 h-16 rounded-full bg-surface-muted flex items-center justify-center mx-auto mb-4"
      >
        <span class="i-carbon-warning text-3xl text-fg-subtle" />
      </div>
      <p class="text-fg font-medium mb-1">加载失败</p>
      <p class="text-sm text-fg-subtle mb-6">请检查网络连接后重试</p>
      <UButton color="primary" variant="outline" @click="loadFavorites">重新加载</UButton>
    </div>

    <!-- Empty -->
    <div v-else-if="displayItems.length === 0" class="text-center py-20">
      <div
        class="w-20 h-20 rounded-full bg-surface-muted flex items-center justify-center mx-auto mb-4"
      >
        <span class="i-carbon-favorite text-4xl text-fg-subtle" />
      </div>
      <p class="text-fg font-medium mb-1">
        暂无收藏{{ activeTab === 'product' ? '商品' : '文章' }}
      </p>
      <p class="text-sm text-fg-subtle">去发现你喜欢的内容吧</p>
    </div>

    <!-- Product Grid -->
    <div v-else-if="activeTab === 'product'" class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div
        v-for="item in displayItems"
        :key="item.id"
        class="bg-surface rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 group cursor-pointer"
      >
        <div class="relative aspect-square bg-surface-muted overflow-hidden">
          <UiImage
            v-if="item.item_image"
            :src="item.item_image"
            :alt="item.item_title"
            class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
          <span v-else class="i-carbon-package w-12 h-12 text-fg-subtle" />
          <!-- 取消收藏按钮 -->
          <button
            class="absolute top-3 right-3 w-9 h-9 rounded-full bg-surface/80 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 hover:bg-red-50 hover:scale-110"
            @click.stop="handleRemove(item)"
          >
            <span class="i-carbon-favorite-filled w-4 h-4 text-red-500" />
          </button>
        </div>
        <div class="p-4">
          <p
            class="text-sm font-medium text-fg line-clamp-1 group-hover:text-skin transition-colors"
          >
            {{ item.item_title }}
          </p>
          <p v-if="priceEnabled && item.item_detail" class="text-lg font-bold text-fg mt-2">
            {{ favoritePrice(item) }}
          </p>
        </div>
      </div>
    </div>

    <!-- Article List -->
    <div v-else class="space-y-3">
      <div
        v-for="item in displayItems"
        :key="item.id"
        class="bg-surface rounded-2xl shadow-sm hover:shadow-md transition-all duration-300 group cursor-pointer"
      >
        <div class="flex gap-4 p-4">
          <div
            class="w-28 h-28 rounded-xl bg-surface-muted flex items-center justify-center shrink-0 overflow-hidden"
          >
            <UiImage
              v-if="item.item_image"
              :src="item.item_image"
              :alt="item.item_title"
              class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <span v-else class="i-carbon-document text-3xl text-fg-subtle" />
          </div>
          <div class="flex-1 min-w-0 flex flex-col justify-between py-1">
            <div>
              <p
                class="text-sm font-medium text-fg line-clamp-1 group-hover:text-skin transition-colors"
              >
                {{ item.item_title }}
              </p>
              <p class="text-xs text-fg-subtle mt-1 line-clamp-2">{{ item.item_description }}</p>
            </div>
            <div class="flex items-center justify-between mt-3">
              <span class="text-xs text-fg-subtle">收藏于 {{ item.created_at?.slice(0, 10) }}</span>
              <button
                class="text-xs text-red-500 opacity-0 group-hover:opacity-100 transition-opacity hover:underline"
                @click.stop="handleRemove(item)"
              >
                取消收藏
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
